const { validationResult } = require('express-validator');
const productService = require('../services/productService');

// POST /api/products
const createProduct = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, message: 'Validation error', errors: errors.array() });
    }
    const product = await productService.createProduct(req.body, req.user.id);
    res.status(201).json({ success: true, message: 'Product created', data: { product } });
  } catch (error) {
    next(error);
  }
};

// GET /api/products
const getAllProducts = async (req, res, next) => {
  try {
    console.log('[ProductController][Debug] Incoming query params for products list:', req.query);
    
    const result = await productService.getAllProducts(req.query);
    
    console.log(`[ProductController][Debug] DB Retrieval successfully completed. Found total: ${result.products.length} products.`);
    
    if (result.products.length === 0) {
      console.warn('[ProductController][Debug] DB query returned zero items. Verify MongoDB collection "products" or Supabase "products" table.');
    } else {
      console.log('[ProductController][Debug] First product preview:', result.products[0].name);
    }
    
    // Check if raw clean array format is requested
    if (req.query.raw === 'true') {
      const rawProducts = result.products.map(p => {
        // Handle Mongoose documents and plain objects dynamically
        const json = p.toJSON ? p.toJSON() : p;
        return {
          ...json,
          _id: json._id || json.id,
          name: json.name,
          category: json.category,
          price: json.discountPrice > 0 ? json.discountPrice : json.price,
          stock: json.stock,
          image: json.images?.[0]?.url || json.image || 'https://images.pexels.com/photos/5632398/pexels-photo-5632398.jpeg?w=100'
        };
      });
      console.log(`[ProductController][Debug] Returning clean raw JSON array directly with ${rawProducts.length} items`);
      return res.status(200).json(rawProducts);
    }

    res.status(200).json({ success: true, message: 'Products retrieved', data: result });
  } catch (error) {
    next(error);
  }
};

// GET /api/products/categories
const getCategories = (req, res) => {
  const categories = productService.getCategories();
  res.status(200).json({ success: true, message: 'Categories retrieved', data: { categories } });
};

// GET /api/products/:id
const getProductById = async (req, res, next) => {
  try {
    const product = await productService.getProductById(req.params.id);
    res.status(200).json({ success: true, message: 'Product retrieved', data: { product } });
  } catch (error) {
    next(error);
  }
};

// PUT /api/products/:id
const updateProduct = async (req, res, next) => {
  try {
    const product = await productService.getProductById(req.params.id);
    if (req.user.role !== 'admin' && product.createdBy !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Forbidden. You do not own this product.' });
    }
    const updated = await productService.updateProduct(req.params.id, req.body);
    res.status(200).json({ success: true, message: 'Product updated', data: { product: updated } });
  } catch (error) {
    next(error);
  }
};

// DELETE /api/products/:id
const deleteProduct = async (req, res, next) => {
  try {
    const product = await productService.getProductById(req.params.id);
    if (req.user.role !== 'admin' && product.createdBy !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Forbidden. You do not own this product.' });
    }
    await productService.deleteProduct(req.params.id);
    res.status(200).json({ success: true, message: 'Product deleted', data: null });
  } catch (error) {
    next(error);
  }
};

// PATCH /api/products/:id/stock
const updateStock = async (req, res, next) => {
  try {
    const { quantity } = req.body;
    const product = await productService.updateStock(req.params.id, quantity);
    res.status(200).json({ success: true, message: 'Stock updated', data: { product } });
  } catch (error) {
    next(error);
  }
};

// POST /api/products/:id/reviews
const addReview = async (req, res, next) => {
  try {
    const reviewData = { ...req.body, userId: req.user.id, userName: req.user.name };
    const product = await productService.addReview(req.params.id, reviewData);
    res.status(201).json({ success: true, message: 'Review added', data: { product } });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createProduct,
  getAllProducts,
  getCategories,
  getProductById,
  updateProduct,
  deleteProduct,
  updateStock,
  addReview,
};
