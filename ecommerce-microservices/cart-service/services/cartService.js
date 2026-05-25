const axios = require('axios');
const Cart = require('../models/Cart');

// Fetch product info from product-service
const fetchProduct = async (productId, authToken) => {
  try {
    const response = await axios.get(
      `${process.env.PRODUCT_SERVICE_URL}/api/products/${productId}`,
      { headers: { Authorization: authToken } }
    );
    return response.data.data.product;
  } catch (error) {
    const err = new Error('Product not found or product service unavailable');
    err.statusCode = 404;
    throw err;
  }
};

// Get or create a cart for the user
const getOrCreateCart = async (userId) => {
  let cart = await Cart.findOne({ userId });
  if (!cart) {
    cart = await Cart.create({ userId, items: [] });
  }
  return cart;
};

// Get user cart
const getCart = async (userId) => {
  const cart = await getOrCreateCart(userId);
  return cart;
};

// Add item to cart
const addToCart = async (userId, productId, quantity, authToken) => {
  // Verify product exists and get details
  const product = await fetchProduct(productId, authToken);

  if (product.stock < quantity) {
    const error = new Error(`Insufficient stock. Available: ${product.stock}`);
    error.statusCode = 400;
    throw error;
  }

  const cart = await getOrCreateCart(userId);
  const existingItem = cart.items.find((item) => item.productId === productId);

  if (existingItem) {
    // Update quantity if item already in cart
    existingItem.quantity += quantity;
  } else {
    // Add new item
    cart.items.push({
      productId,
      name: product.name,
      price: product.discountPrice > 0 ? product.discountPrice : product.price,
      quantity,
      image: product.images && product.images.length > 0 ? product.images[0].url : '',
    });
  }

  await cart.save();
  return cart;
};

// Remove item from cart
const removeFromCart = async (userId, productId) => {
  const cart = await Cart.findOne({ userId });
  if (!cart) {
    const error = new Error('Cart not found');
    error.statusCode = 404;
    throw error;
  }

  cart.items = cart.items.filter((item) => item.productId !== productId);
  await cart.save();
  return cart;
};

// Update item quantity
const updateQuantity = async (userId, productId, quantity) => {
  const cart = await Cart.findOne({ userId });
  if (!cart) {
    const error = new Error('Cart not found');
    error.statusCode = 404;
    throw error;
  }

  const item = cart.items.find((item) => item.productId === productId);
  if (!item) {
    const error = new Error('Item not found in cart');
    error.statusCode = 404;
    throw error;
  }

  if (quantity <= 0) {
    // Remove item if quantity is zero or negative
    cart.items = cart.items.filter((i) => i.productId !== productId);
  } else {
    item.quantity = quantity;
  }

  await cart.save();
  return cart;
};

// Clear the entire cart (called after order placement)
const clearCart = async (userId) => {
  const cart = await Cart.findOne({ userId });
  if (cart) {
    cart.items = [];
    await cart.save();
  }
  return cart;
};

module.exports = { getCart, addToCart, removeFromCart, updateQuantity, clearCart };
