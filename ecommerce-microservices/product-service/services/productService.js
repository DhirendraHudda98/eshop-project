const Product = require('../models/Product');
const cacheService = require('./cacheService');
const { normalizeProductName, escapeRegex } = require('./imageService');
const { createClient } = require('@supabase/supabase-js');

// Initialize Supabase client for synchronizing product updates in real-time
let supabase = null;
if (process.env.SUPABASE_URL && process.env.SUPABASE_KEY) {
  supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY);
  console.log('[ProductService] Supabase client initialized for database synchronization.');
} else {
  console.warn('[ProductService] Supabase credentials missing. Synchronization is disabled.');
}

// Convert 24-character hex MongoDB ID to deterministic 36-character UUID
function mongoIdToUuid(mongoId) {
  if (!mongoId) return null;
  const idStr = mongoId.toString();
  if (idStr.length !== 24) return idStr;
  const p1 = idStr.substring(0, 8);
  const p2 = idStr.substring(8, 12);
  const p3 = idStr.substring(12, 16);
  const p4 = idStr.substring(16, 20);
  const p5 = idStr.substring(20, 24) + '00000000';
  return `${p1}-${p2}-${p3}-${p4}-${p5}`;
}

// Convert 36-character UUID back to 24-character hexadecimal MongoDB ObjectId
function uuidToMongoId(uuid) {
  if (!uuid) return null;
  const cleaned = uuid.replace(/-/g, '');
  if (cleaned.length >= 24) {
    return cleaned.substring(0, 24);
  }
  return cleaned.padEnd(24, '0');
}

function isUuidLike(id) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(id || ''));
}

async function findSupabaseProductByAnyId(id) {
  if (!supabase) return null;

  const directMatch = isUuidLike(id);
  if (directMatch) {
    const { data, error } = await supabase.from('products').select('*').eq('id', id).single();
    if (!error && data) return data;
  }

  const { data, error } = await supabase.from('products').select('*');
  if (error || !data) return null;

  return data.find((product) => uuidToMongoId(product.id) === String(id));
}

// Map a Supabase row to a standard Mongoose-compatible Product object
function supabaseToMongoProduct(sp) {
  const mongoId = uuidToMongoId(sp.id);
  return {
    _id: mongoId,
    id: sp.id,
    name: sp.name,
    description: sp.description,
    price: sp.price,
    discountPrice: sp.discount_price || 0,
    category: sp.category,
    brand: sp.brand || '',
    stock: sp.stock || 0,
    images: sp.images || [],
    ratings: {
      average: sp.ratings_average || 0,
      count: sp.ratings_count || 0
    },
    isActive: sp.is_active !== false,
    isFeatured: !!sp.is_featured,
    createdAt: sp.created_at || new Date().toISOString(),
    updatedAt: sp.updated_at || new Date().toISOString(),
  };
}

// Synchronize created/updated products to Supabase
const syncProductToSupabase = async (product) => {
  if (!supabase) return;
  try {
    const uuid = mongoIdToUuid(product._id);
    const payload = {
      id: uuid,
      name: product.name,
      description: product.description,
      price: product.price,
      discount_price: product.discountPrice || 0,
      category: product.category,
      brand: product.brand || null,
      stock: product.stock || 0,
      sku: product.sku || null,
      images: product.images || [],
      ratings_average: product.ratings?.average || 0,
      ratings_count: product.ratings?.count || 0,
      is_active: product.isActive !== false,
      is_featured: !!product.isFeatured,
      tags: product.tags || [],
      updated_at: new Date().toISOString()
    };

    console.log(`[ProductService][SupabaseSync] Upserting product to Supabase: "${product.name}" (UUID: ${uuid})`);
    const { error } = await supabase.from('products').upsert(payload);
    if (error) {
      console.error(`[ProductService][SupabaseSync] Supabase upsert failed: ${error.message}`);
    } else {
      console.log(`[ProductService][SupabaseSync] Successfully synchronized product to Supabase.`);
    }
  } catch (err) {
    console.error(`[ProductService][SupabaseSync] Sync error: ${err.message}`);
  }
};

// Synchronize deleted/deactivated products to Supabase
const syncDeleteToSupabase = async (productId) => {
  if (!supabase) return;
  try {
    const uuid = mongoIdToUuid(productId);
    console.log(`[ProductService][SupabaseSync] Deactivating product in Supabase (UUID: ${uuid})`);
    const { error } = await supabase.from('products').update({ is_active: false }).eq('id', uuid);
    if (error) {
      console.error(`[ProductService][SupabaseSync] Supabase deactivation failed: ${error.message}`);
    } else {
      console.log(`[ProductService][SupabaseSync] Successfully deactivated product in Supabase.`);
    }
  } catch (err) {
    console.error(`[ProductService][SupabaseSync] Sync delete error: ${err.message}`);
  }
};

// Automatically enforce the limit of 20 active products per category (deactivating the oldest excess items)
const enforceCategoryLimit = async (category) => {
  if (!category) return;
  try {
    const categoryLower = category.toLowerCase();
    
    const count = await Product.countDocuments({ category: categoryLower, isActive: true });
    
    if (count > 20) {
      const excess = count - 20;
      console.log(`[ProductService] Category "${categoryLower}" has ${count} active products. Automatically cleaning up oldest ${excess} excess products...`);
      
      const excessProducts = await Product.find({ category: categoryLower, isActive: true })
        .sort({ createdAt: 1 })
        .limit(excess);
        
      for (const prod of excessProducts) {
        console.log(`[ProductService] Cleaning up excess product: "${prod.name}" (ID: ${prod._id})`);
        await Product.findByIdAndUpdate(prod._id, { isActive: false });
        syncDeleteToSupabase(prod._id).catch(err => console.error('[SupabaseSync] Error deactivating excess product:', err));
        await cacheService.del(`detail:${prod._id}`);
      }
      
      await cacheService.delPattern('list:*');
      console.log(`[ProductService] Category "${categoryLower}" limit enforced successfully.`);
    }
  } catch (err) {
    console.error(`[ProductService] Failed to enforce category limit: ${err.message}`);
  }
};

// Create a new product (admin only)
const createProduct = async (productData, adminId) => {
  const name = productData.name.trim();
  const normalizedName = normalizeProductName(name);

  // Check if a product with the same name already exists (case-insensitive)
  const existingProduct = await Product.findOne({
    name: { $regex: new RegExp(`^${escapeRegex(normalizedName)}$`, 'i') },
    isActive: true
  });

  if (existingProduct && existingProduct.images && existingProduct.images.length > 0) {
    console.log(`[ProductService] [DEDUPLICATE] Product with name "${name}" already exists! Reusing existing image.`);
    productData.images = existingProduct.images;
  }

  const product = await Product.create({ ...productData, name, createdBy: adminId });
  
  // Invalidate product lists so the new product shows up
  await cacheService.delPattern('list:*');
  
  // Sync to Supabase in real-time
  syncProductToSupabase(product).catch(err => console.error('[SupabaseSync] Error syncing created product:', err));

  // Automatically enforce maximum of 20 products per category
  await enforceCategoryLimit(product.category);

  return product;
};

// Get all active products with filtering, sorting, pagination
const getAllProducts = async (query) => {
  // Generate a deterministic cache key based on query filters
  const cacheKey = `list:${JSON.stringify(query)}`;
  
  try {
    const cachedData = await cacheService.get(cacheKey);
    if (cachedData) {
      console.log(`[ProductService] Cache HIT for product list (Key: ${cacheKey})`);
      return cachedData;
    }
  } catch (err) {
    console.error(`[ProductService] Cache lookup error for list: ${err.message}`);
  }

  console.log(`[ProductService] Cache MISS for product list. Fetching from database...`);
  
  const {
    page = 1,
    limit = 10,
    category,
    minPrice,
    maxPrice,
    search,
    sortBy = 'createdAt',
    order = 'desc',
    featured,
    createdBy,
    showAll,
    ids,
  } = query;

  const filter = {};
  if (showAll !== 'true') {
    filter.isActive = true;
  }

  if (ids) {
    const idArray = ids.split(',').map(id => id.trim()).filter(id => id.length > 0);
    filter._id = { $in: idArray };
  }

  if (category) filter.category = category.toLowerCase();
  if (featured === 'true') filter.isFeatured = true;
  if (createdBy) filter.createdBy = createdBy;
  if (minPrice || maxPrice) {
    filter.price = {};
    if (minPrice) filter.price.$gte = Number(minPrice);
    if (maxPrice) filter.price.$lte = Number(maxPrice);
  }
  if (search) {
    filter.$text = { $search: search };
  }

  const sortOrder = order === 'asc' ? 1 : -1;
  const sortOptions = { [sortBy]: sortOrder };

  // 1. Fetch matching products from MongoDB
  const products = await Product.find(filter);

  // 2. Fetch products from Supabase
  let supabaseProducts = [];
  if (supabase) {
    try {
      const { data, error } = await supabase.from('products').select('*');
      if (!error && data) {
        supabaseProducts = data;
      }
    } catch (err) {
      console.error('[ProductService] Supabase fetch error:', err.message);
    }
  }

  // 3. Merge and de-duplicate both sources by normalized product name
  let mergedProducts = [...products];
  const existingNames = new Set(products.map(p => p.name.toLowerCase().trim()));

  for (const sp of supabaseProducts) {
    const spNameLower = sp.name.toLowerCase().trim();
    if (!existingNames.has(spNameLower)) {
      const mapped = supabaseToMongoProduct(sp);
      
      // Apply filters manually to Supabase product
      if (showAll !== 'true' && !mapped.isActive) continue;
      if (category && mapped.category !== category.toLowerCase()) continue;
      if (featured === 'true' && !mapped.isFeatured) continue;
      if (createdBy && mapped.createdBy !== createdBy) continue;
      
      if (minPrice && mapped.price < Number(minPrice)) continue;
      if (maxPrice && mapped.price > Number(maxPrice)) continue;
      
      if (search) {
        const searchRegex = new RegExp(search, 'i');
        if (!searchRegex.test(mapped.name) && !searchRegex.test(mapped.description)) {
          continue;
        }
      }
      
      mergedProducts.push(mapped);
      existingNames.add(spNameLower);
    }
  }

  // 4. Sort the combined list
  mergedProducts.sort((a, b) => {
    let valA = a[sortBy];
    let valB = b[sortBy];
    
    if (sortBy === 'createdAt') {
      valA = new Date(a.createdAt).getTime();
      valB = new Date(b.createdAt).getTime();
    }
    
    if (valA < valB) return sortOrder === 1 ? -1 : 1;
    if (valA > valB) return sortOrder === 1 ? 1 : -1;
    return 0;
  });

  const total = mergedProducts.length;

  // 5. Apply pagination (skip and limit)
  const skip = (Number(page) - 1) * Number(limit);
  const paginatedProducts = mergedProducts.slice(skip, skip + Number(limit));

  const result = {
    products: paginatedProducts,
    pagination: {
      total,
      page: Number(page),
      limit: Number(limit),
      totalPages: Math.ceil(total / Number(limit)),
    },
  };

  // Cache results for 5 minutes (300 seconds)
  await cacheService.set(cacheKey, result, 300);

  return result;
};

// Get a single product by ID (handles both MongoDB ObjectId and Supabase UUID)
const getProductById = async (id) => {
  const cacheKey = `detail:${id}`;

  try {
    const cachedProduct = await cacheService.get(cacheKey);
    if (cachedProduct) {
      console.log(`[ProductService] Cache HIT for product details (Key: ${cacheKey})`);
      return cachedProduct;
    }
  } catch (err) {
    console.error(`[ProductService] Cache lookup error for detail: ${err.message}`);
  }

  console.log(`[ProductService] Cache MISS for product detail (${id}). Fetching from databases...`);

  let product = null;
  let isUuid = false;

  // Check if ID is a standard 36-character UUID
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (uuidRegex.test(id)) {
    isUuid = true;
  }

  // 1. Try querying MongoDB. If the caller passed a UUID and Supabase is unavailable,
  //    attempt a deterministic conversion back to a Mongo ObjectId and query MongoDB.
  try {
    const mongoLookupId = isUuid ? uuidToMongoId(id) : id;
    if (mongoLookupId) {
      product = await Product.findOne({ _id: mongoLookupId, isActive: true });
    }
  } catch (err) {
    console.warn(`[ProductService] MongoDB query failed or CastError for ID ${id}: ${err.message}`);
  }

  // 2. If not found in MongoDB (or it's a UUID), query Supabase as fallback
  if (!product && supabase) {
    try {
      const targetUuid = isUuid ? id : mongoIdToUuid(id);
      if (targetUuid) {
        console.log(`[ProductService] Product not found in MongoDB. Trying Supabase with UUID: ${targetUuid}`);
        const { data, error } = await supabase
          .from('products')
          .select('*')
          .eq('id', targetUuid)
          .eq('is_active', true)
          .single();

        if (!error && data) {
          console.log(`[ProductService] ✓ Found product in Supabase: "${data.name}"`);
          product = supabaseToMongoProduct(data);
        }
      }
    } catch (err) {
      console.error('[ProductService] Supabase query error in getProductById:', err.message);
    }
  }

  if (!product) {
    const error = new Error('Product not found');
    error.statusCode = 404;
    throw error;
  }

  // Cache individual product details for 5 minutes (300 seconds)
  await cacheService.set(cacheKey, product, 300);

  return product;
};

// Update a product (admin only)
const updateProduct = async (id, updates) => {
  const supabaseProduct = await findSupabaseProductByAnyId(id);
  if (supabaseProduct) {
    const productId = supabaseProduct.id;
    const payload = {
      name: updates.name,
      description: updates.description,
      price: updates.price,
      discount_price: updates.discountPrice ?? updates.discount_price ?? 0,
      category: updates.category,
      brand: updates.brand || null,
      stock: updates.stock ?? 0,
      images: updates.images || [],
      is_featured: !!updates.isFeatured,
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await supabase
      .from('products')
      .update(payload)
      .eq('id', productId)
      .select('*')
      .single();

    if (error || !data) {
      const err = new Error('Product not found');
      err.statusCode = 404;
      throw err;
    }

    // Persist the updated Supabase row into MongoDB so subsequent Mongo reads are consistent
    try {
      const mongoId = uuidToMongoId(productId);
      const mongoPayload = {
        name: data.name,
        description: data.description,
        price: data.price,
        discountPrice: data.discount_price ?? data.discountPrice ?? 0,
        category: data.category,
        brand: data.brand || '',
        stock: data.stock ?? 0,
        images: data.images || [],
        isActive: data.is_active !== false,
        isFeatured: !!data.is_featured,
        updatedAt: data.updated_at || new Date().toISOString(),
      };

      await Product.findOneAndUpdate({ _id: mongoId }, mongoPayload, {
        new: true,
        upsert: true,
        setDefaultsOnInsert: true,
        runValidators: true,
      });
    } catch (syncErr) {
      console.warn('[ProductService] Failed to persist Supabase update to Mongo:', syncErr.message);
    }

    // Invalidate caches for UUID, Supabase id and Mongo id variants
    await Promise.all([
      cacheService.del(`detail:${id}`),
      cacheService.del(`detail:${productId}`),
      cacheService.del(`detail:${uuidToMongoId(productId)}`),
      cacheService.delPattern('list:*'),
    ]);

    // Prefer returning the Mongo document if available
    try {
      const mongoDoc = await Product.findById(uuidToMongoId(productId));
      if (mongoDoc) return mongoDoc;
    } catch (e) {
      // fall back to mapping Supabase row
    }

    return supabaseToMongoProduct(data);
  }

  // If Supabase is not available or no matching Supabase row was found,
  // accept UUID-looking ids by converting them back to a Mongo id for the DB update.
  const updateTargetId = isUuidLike(id) ? uuidToMongoId(id) : id;
  const product = await Product.findByIdAndUpdate(updateTargetId, updates, {
    new: true,
    runValidators: true,
  });
  if (!product) {
    // If product doesn't exist in Mongo, create it as an upsert for admin PUT
    try {
      const createPayload = { ...updates };
      // Ensure numeric fields are set properly
      if (createPayload.discount_price !== undefined && createPayload.discountPrice === undefined) {
        createPayload.discountPrice = createPayload.discount_price;
      }
      const created = await Product.create({ _id: updateTargetId, ...createPayload });
      // Invalidate caches
      await Promise.all([
        cacheService.del(`detail:${id}`),
        cacheService.delPattern('list:*'),
      ]);
      // Sync the newly created product to Supabase
      syncProductToSupabase(created).catch(err => console.error('[SupabaseSync] Error syncing created product from upsert:', err));
      return created;
    } catch (err) {
      const error = new Error('Product not found');
      error.statusCode = 404;
      throw error;
    }
  }

  // Invalidate product details cache and list caches
  await Promise.all([
    cacheService.del(`detail:${id}`),
    cacheService.delPattern('list:*'),
  ]);

  // Sync to Supabase in real-time
  syncProductToSupabase(product).catch(err => console.error('[SupabaseSync] Error syncing updated product:', err));

  // Automatically enforce the 20 active products limit for the category
  await enforceCategoryLimit(product.category);

  return product;
};

// Delete (soft delete) a product
const deleteProduct = async (id) => {
  const supabaseProduct = await findSupabaseProductByAnyId(id);
  if (supabaseProduct) {
    const productId = supabaseProduct.id;
    const { data, error } = await supabase
      .from('products')
      .update({ is_active: false, updated_at: new Date().toISOString() })
      .eq('id', productId)
      .select('*')
      .single();

    if (error || !data) {
      const err = new Error('Product not found');
      err.statusCode = 404;
      throw err;
    }

    await Promise.all([
      cacheService.del(`detail:${id}`),
      cacheService.del(`detail:${productId}`),
      cacheService.delPattern('list:*'),
    ]);

    return supabaseToMongoProduct(data);
  }

  // Similar fallback for delete: convert UUID-like ids back to Mongo ids if needed.
  const deleteTargetId = isUuidLike(id) ? uuidToMongoId(id) : id;
  const product = await Product.findByIdAndUpdate(deleteTargetId, { isActive: false }, { new: true });
  if (!product) {
    const error = new Error('Product not found');
    error.statusCode = 404;
    throw error;
  }

  // Invalidate caches
  await Promise.all([
    cacheService.del(`detail:${id}`),
    cacheService.delPattern('list:*'),
  ]);

  // Sync delete (deactivation) to Supabase
  syncDeleteToSupabase(id).catch(err => console.error('[SupabaseSync] Error syncing deleted product:', err));

  return product;
};

// Update stock (used by order service)
const updateStock = async (id, quantity) => {
  const product = await Product.findById(id);
  if (!product) {
    const error = new Error('Product not found');
    error.statusCode = 404;
    throw error;
  }
  if (product.stock < quantity) {
    const error = new Error(`Insufficient stock. Available: ${product.stock}`);
    error.statusCode = 400;
    throw error;
  }
  product.stock -= quantity;
  await product.save();

  // Invalidate caches to guarantee accurate inventory numbers across calls
  await Promise.all([
    cacheService.del(`detail:${id}`),
    cacheService.delPattern('list:*'),
  ]);

  // Sync to Supabase in real-time to keep inventory accurate
  syncProductToSupabase(product).catch(err => console.error('[SupabaseSync] Error syncing stock update:', err));

  return product;
};

// Add a review to a product
const addReview = async (productId, reviewData) => {
  const product = await Product.findById(productId);
  if (!product) {
    const error = new Error('Product not found');
    error.statusCode = 404;
    throw error;
  }

  // Check if user already reviewed
  const existingReview = product.reviews.find((r) => r.userId === reviewData.userId);
  if (existingReview) {
    const error = new Error('You have already reviewed this product');
    error.statusCode = 409;
    throw error;
  }

  product.reviews.push(reviewData);
  // Recalculate average rating
  const totalRating = product.reviews.reduce((sum, r) => sum + r.rating, 0);
  product.ratings.average = (totalRating / product.reviews.length).toFixed(1);
  product.ratings.count = product.reviews.length;

  await product.save();

  // Invalidate caches
  await Promise.all([
    cacheService.del(`detail:${productId}`),
    cacheService.delPattern('list:*'),
  ]);

  return product;
};

// Get products by category
const getCategories = () => {
  return ['electronics', 'clothing', 'books', 'home', 'sports', 'beauty', 'food', 'other'];
};

module.exports = {
  createProduct,
  getAllProducts,
  getProductById,
  updateProduct,
  deleteProduct,
  updateStock,
  addReview,
  getCategories,
};
