const Interaction = require('../models/Interaction');
const axios = require('axios');

const PRODUCT_SERVICE_URL = process.env.PRODUCT_SERVICE_URL || 'http://localhost:3002';

// Helper function to fetch full product details from Product Service
const fetchProductDetails = async (productIds) => {
  if (!productIds || productIds.length === 0) return [];
  try {
    const idsString = productIds.join(',');
    const response = await axios.get(`${PRODUCT_SERVICE_URL}/api/products?limit=50&ids=${idsString}`);
    if (response.data && response.data.success && response.data.data?.products) {
      // Sort products to match the requested IDs order
      const productsMap = {};
      response.data.data.products.forEach(p => {
        const id = p._id || p.id;
        productsMap[id] = p;
      });
      return productIds
        .map(id => productsMap[id])
        .filter(Boolean);
    }
    return [];
  } catch (error) {
    console.error('[RecommendationController] Error calling Product Service:', error.message);
    return [];
  }
};

// Helper to fetch products by category
const fetchProductsByCategory = async (category, excludeProductId, limit = 6) => {
  try {
    const response = await axios.get(`${PRODUCT_SERVICE_URL}/api/products?limit=${limit + 1}&category=${encodeURIComponent(category)}`);
    if (response.data && response.data.success && response.data.data?.products) {
      return response.data.data.products
        .filter(p => (p._id || p.id) !== excludeProductId)
        .slice(0, limit);
    }
    return [];
  } catch (error) {
    console.error('[RecommendationController] Error fetching category products:', error.message);
    return [];
  }
};

// Helper to fetch a single product details
const fetchSingleProduct = async (productId) => {
  try {
    const response = await axios.get(`${PRODUCT_SERVICE_URL}/api/products/${productId}`);
    if (response.data && response.data.success && response.data.data?.product) {
      return response.data.data.product;
    }
    return null;
  } catch (error) {
    console.error(`[RecommendationController] Error calling Product Service for ${productId}:`, error.message);
    return null;
  }
};

// 1. Track User Interaction (view, click)
const trackInteraction = async (req, res, next) => {
  try {
    const { productId, eventType, guestId } = req.body;
    const userId = req.headers['x-user-id'] || null;

    if (!productId || !eventType) {
      return res.status(400).json({ success: false, message: 'productId and eventType are required' });
    }

    if (!['view', 'click', 'purchase'].includes(eventType)) {
      return res.status(400).json({ success: false, message: 'Invalid eventType' });
    }

    const interaction = await Interaction.create({
      userId,
      guestId,
      productId,
      eventType
    });

    res.status(201).json({
      success: true,
      message: 'Interaction tracked successfully',
      data: interaction
    });
  } catch (error) {
    next(error);
  }
};

// 2. Track Purchases (triggered downstream by Order Service during checkout)
const trackPurchase = async (req, res, next) => {
  try {
    const { userId, items } = req.body;

    if (!userId || !items || !Array.isArray(items)) {
      return res.status(400).json({ success: false, message: 'userId and items array are required' });
    }

    const interactions = items.map(item => ({
      userId,
      productId: item.productId,
      eventType: 'purchase'
    }));

    const created = await Interaction.insertMany(interactions);

    res.status(201).json({
      success: true,
      message: `${created.length} purchase interactions tracked successfully`
    });
  } catch (error) {
    next(error);
  }
};

// 3. GET /api/recommendations/trending
// Score = (purchases * 5) + (views * 1) in the last 7 days
const getTrendingProducts = async (req, res, next) => {
  try {
    const limit = parseInt(req.query.limit) || 10;
    const timeframe = new Date();
    timeframe.setDate(timeframe.getDate() - 7);

    const aggregated = await Interaction.aggregate([
      { 
        $match: { 
          timestamp: { $gte: timeframe }, 
          eventType: { $in: ['view', 'purchase'] } 
        } 
      },
      {
        $group: {
          _id: '$productId',
          score: {
            $sum: {
              $cond: [{ $eq: ['$eventType', 'purchase'] }, 5, 1]
            }
          }
        }
      },
      { $sort: { score: -1 } },
      { $limit: limit }
    ]);

    const productIds = aggregated.map(item => item._id);
    let trendingProducts = await fetchProductDetails(productIds);

    // Fallback: If no trend data exists, fetch featured products or general list
    if (trendingProducts.length === 0) {
      try {
        const response = await axios.get(`${PRODUCT_SERVICE_URL}/api/products?limit=${limit}`);
        trendingProducts = response.data?.data?.products || [];
      } catch (err) {
        console.warn('Fallback trending fetch failed:', err.message);
      }
    }

    res.status(200).json({
      success: true,
      message: 'Trending products retrieved',
      data: trendingProducts
    });
  } catch (error) {
    next(error);
  }
};

// 4. GET /api/recommendations/user
// Dynamic combinations: "You May Also Like" (Collaborative) and "Recently Viewed"
const getUserRecommendations = async (req, res, next) => {
  try {
    const userId = req.headers['x-user-id'] || null;
    const guestId = req.query.guestId || null;
    const limit = parseInt(req.query.limit) || 6;

    const userFilter = {};
    if (userId) {
      userFilter.userId = userId;
    } else if (guestId) {
      userFilter.guestId = guestId;
    } else {
      // Fallback for anonymous users with no tracking info - return trending
      const timeframe = new Date();
      timeframe.setDate(timeframe.getDate() - 14);
      const popular = await Interaction.aggregate([
        { $match: { timestamp: { $gte: timeframe }, eventType: 'view' } },
        { $group: { _id: '$productId', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: limit }
      ]);
      const fallbackProducts = await fetchProductDetails(popular.map(p => p._id));
      return res.status(200).json({
        success: true,
        message: 'Anonymous recommendations retrieved (Popular fallback)',
        data: {
          recentlyViewed: [],
          recommended: fallbackProducts
        }
      });
    }

    // 4.1. Get Recently Viewed (Views sorted descending)
    const recentlyViewedAgg = await Interaction.aggregate([
      { $match: { ...userFilter, eventType: 'view' } },
      { $sort: { timestamp: -1 } },
      { 
        $group: { 
          _id: '$productId', 
          lastViewed: { $first: '$timestamp' } 
        } 
      },
      { $sort: { lastViewed: -1 } },
      { $limit: 10 }
    ]);

    const recentlyViewedIds = recentlyViewedAgg.map(item => item._id);
    const recentlyViewedProducts = await fetchProductDetails(recentlyViewedIds);

    // 4.2. Get "You May Also Like" recommendations (Collaborative Filter based on user's history)
    // Find all products this user has interacted with
    const userInteractions = await Interaction.find({
      ...userFilter,
      eventType: { $in: ['view', 'purchase'] }
    }).distinct('productId');

    let recommendedProducts = [];

    if (userInteractions.length > 0) {
      // Find other users who interacted with the same products
      const similarUsers = await Interaction.find({
        productId: { $in: userInteractions },
        userId: { $ne: userId, $exists: true }
      }).distinct('userId');

      if (similarUsers.length > 0) {
        // Retrieve products these similar users interacted with, excluding what user already saw
        const collAgg = await Interaction.aggregate([
          { 
            $match: { 
              userId: { $in: similarUsers }, 
              productId: { $notin: userInteractions } 
            } 
          },
          { $group: { _id: '$productId', score: { $sum: 1 } } },
          { $sort: { score: -1 } },
          { $limit: limit }
        ]);

        const recommendedIds = collAgg.map(item => item._id);
        recommendedProducts = await fetchProductDetails(recommendedIds);
      }
    }

    // Fallback: If recommended is empty, recommend products from the category of user's last viewed item
    if (recommendedProducts.length === 0 && recentlyViewedProducts.length > 0) {
      const lastProduct = recentlyViewedProducts[0];
      if (lastProduct.category) {
        recommendedProducts = await fetchProductsByCategory(lastProduct.category, lastProduct._id || lastProduct.id, limit);
      }
    }

    // Last Fallback: If still empty, return popular products
    if (recommendedProducts.length === 0) {
      try {
        const response = await axios.get(`${PRODUCT_SERVICE_URL}/api/products?limit=${limit}`);
        recommendedProducts = response.data?.data?.products || [];
      } catch (err) {
        console.warn('User recommendation fallback failed:', err.message);
      }
    }

    res.status(200).json({
      success: true,
      message: 'User recommendations retrieved',
      data: {
        recentlyViewed: recentlyViewedProducts,
        recommended: recommendedProducts
      }
    });
  } catch (error) {
    next(error);
  }
};

// 5. GET /api/recommendations/related/:productId
// Returns "Related Products" (Hybrid: Collaborative + Category Matching) and "Frequently Bought Together"
const getRelatedAndBundledProducts = async (req, res, next) => {
  try {
    const { productId } = req.params;
    const limit = parseInt(req.query.limit) || 6;

    // 5.1. Frequently Bought Together co-occurrence (Association rules on purchases)
    // Find users who purchased the target product
    const buyers = await Interaction.find({
      productId,
      eventType: 'purchase'
    }).distinct('userId');

    let frequentlyBoughtTogether = [];
    if (buyers.length > 0) {
      const boughtTogetherAgg = await Interaction.aggregate([
        { 
          $match: { 
            userId: { $in: buyers.filter(Boolean) }, 
            productId: { $ne: productId }, 
            eventType: 'purchase' 
          } 
        },
        { $group: { _id: '$productId', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 3 } // Usually 2 or 3 items
      ]);

      const boughtTogetherIds = boughtTogetherAgg.map(item => item._id);
      frequentlyBoughtTogether = await fetchProductDetails(boughtTogetherIds);
    }

    // 5.2. Related Products: Collaborative co-viewing + Category fallback
    // Find users who viewed/purchased the target product
    const coInteractions = await Interaction.find({
      productId,
      eventType: { $in: ['view', 'purchase'] }
    }).distinct('userId');

    let relatedProducts = [];
    if (coInteractions.length > 0) {
      const coOccurringAgg = await Interaction.aggregate([
        { 
          $match: { 
            userId: { $in: coInteractions.filter(Boolean) }, 
            productId: { $ne: productId } 
          } 
        },
        { $group: { _id: '$productId', score: { $sum: 1 } } },
        { $sort: { score: -1 } },
        { $limit: limit }
      ]);

      const coOccurringIds = coOccurringAgg.map(item => item._id);
      relatedProducts = await fetchProductDetails(coOccurringIds);
    }

    // Fetch target product to get category for fallback
    const targetProduct = await fetchSingleProduct(productId);
    
    // Category fallback to fill the rest of related products
    if (targetProduct && targetProduct.category) {
      const neededCount = limit - relatedProducts.length;
      if (neededCount > 0) {
        const categoryProducts = await fetchProductsByCategory(
          targetProduct.category,
          productId,
          neededCount + 5 // Fetch slightly more to ensure filtering doesn't leave gaps
        );
        
        // Merge without duplicates
        const existingIds = new Set(relatedProducts.map(p => p._id || p.id));
        categoryProducts.forEach(p => {
          const id = p._id || p.id;
          if (!existingIds.has(id) && relatedProducts.length < limit) {
            relatedProducts.push(p);
          }
        });
      }

      // If Frequently Bought Together is empty, fallback to highly rated items in the same category
      if (frequentlyBoughtTogether.length === 0) {
        frequentlyBoughtTogether = (await fetchProductsByCategory(targetProduct.category, productId, 2));
      }
    }

    res.status(200).json({
      success: true,
      message: 'Related and bundled products retrieved',
      data: {
        related: relatedProducts,
        frequentlyBoughtTogether: frequentlyBoughtTogether
      }
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  trackInteraction,
  trackPurchase,
  getTrendingProducts,
  getUserRecommendations,
  getRelatedAndBundledProducts
};
