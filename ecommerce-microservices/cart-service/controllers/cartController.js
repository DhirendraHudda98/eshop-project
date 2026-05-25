const cartService = require('../services/cartService');

// GET /api/cart
const getCart = async (req, res, next) => {
  try {
    const cart = await cartService.getCart(req.user.id);
    res.status(200).json({ success: true, message: 'Cart retrieved', data: { cart } });
  } catch (error) {
    next(error);
  }
};

// POST /api/cart/add
const addToCart = async (req, res, next) => {
  try {
    const { productId, quantity = 1 } = req.body;
    if (!productId) {
      return res.status(400).json({ success: false, message: 'Product ID is required' });
    }
    const authToken = req.headers.authorization;
    const cart = await cartService.addToCart(req.user.id, productId, Number(quantity), authToken);
    res.status(200).json({ success: true, message: 'Item added to cart', data: { cart } });
  } catch (error) {
    next(error);
  }
};

// DELETE /api/cart/remove/:productId
const removeFromCart = async (req, res, next) => {
  try {
    const cart = await cartService.removeFromCart(req.user.id, req.params.productId);
    res.status(200).json({ success: true, message: 'Item removed from cart', data: { cart } });
  } catch (error) {
    next(error);
  }
};

// PATCH /api/cart/update/:productId
const updateQuantity = async (req, res, next) => {
  try {
    const { quantity } = req.body;
    if (quantity === undefined) {
      return res.status(400).json({ success: false, message: 'Quantity is required' });
    }
    const cart = await cartService.updateQuantity(req.user.id, req.params.productId, Number(quantity));
    res.status(200).json({ success: true, message: 'Cart updated', data: { cart } });
  } catch (error) {
    next(error);
  }
};

// DELETE /api/cart/clear
const clearCart = async (req, res, next) => {
  try {
    const cart = await cartService.clearCart(req.user.id);
    res.status(200).json({ success: true, message: 'Cart cleared', data: { cart } });
  } catch (error) {
    next(error);
  }
};

module.exports = { getCart, addToCart, removeFromCart, updateQuantity, clearCart };
