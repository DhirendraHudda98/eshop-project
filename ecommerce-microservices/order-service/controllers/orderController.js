const { validationResult } = require('express-validator');
const orderService = require('../services/orderService');

// POST /api/orders
const createOrder = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, message: 'Validation error', errors: errors.array() });
    }
    const order = await orderService.createOrder(
      req.user.id,
      req.body,
      req.headers.authorization,
      req.user.email
    );
    res.status(201).json({ success: true, message: 'Order created successfully', data: { order } });
  } catch (error) {
    next(error);
  }
};

// GET /api/orders (user's orders)
const getUserOrders = async (req, res, next) => {
  try {
    const { page = 1, limit = 10 } = req.query;
    const result = await orderService.getUserOrders(req.user.id, Number(page), Number(limit));
    res.status(200).json({ success: true, message: 'Orders retrieved', data: result });
  } catch (error) {
    next(error);
  }
};

// GET /api/orders/:id
const getOrderById = async (req, res, next) => {
  try {
    const isAdmin = req.user.role === 'admin';
    const order = await orderService.getOrderById(req.params.id, req.user.id, isAdmin);
    res.status(200).json({ success: true, message: 'Order retrieved', data: { order } });
  } catch (error) {
    next(error);
  }
};

// PATCH /api/orders/:id/status (admin & seller)
const updateOrderStatus = async (req, res, next) => {
  try {
    const { status, note } = req.body;
    if (!status) {
      return res.status(400).json({ success: false, message: 'Status is required' });
    }

    if (req.user.role === 'seller') {
      const order = await orderService.getOrderById(req.params.id, null, true);
      const ownsAnyItem = order.items.some(item => item.sellerId === req.user.id);
      if (!ownsAnyItem) {
        return res.status(403).json({ success: false, message: 'Forbidden. You do not own any items in this order.' });
      }
    } else if (req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Forbidden. Only admins or sellers can update order status.' });
    }

    const order = await orderService.updateOrderStatus(req.params.id, status, note);
    res.status(200).json({ success: true, message: 'Order status updated', data: { order } });
  } catch (error) {
    next(error);
  }
};

// GET /api/orders/seller/all (seller)
const getSellerOrders = async (req, res, next) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const result = await orderService.getSellerOrders(req.user.id, Number(page), Number(limit));
    res.status(200).json({ success: true, message: 'Seller orders retrieved', data: result });
  } catch (error) {
    next(error);
  }
};

// GET /api/orders/seller/analytics (seller)
const getSellerAnalytics = async (req, res, next) => {
  try {
    const result = await orderService.getSellerAnalytics(req.user.id);
    res.status(200).json({ success: true, message: 'Seller analytics retrieved', data: result });
  } catch (error) {
    next(error);
  }
};

// GET /api/orders/admin/analytics (admin)
const getAdminAnalytics = async (req, res, next) => {
  try {
    const result = await orderService.getAdminAnalytics();
    res.status(200).json({ success: true, message: 'Admin analytics retrieved', data: result });
  } catch (error) {
    next(error);
  }
};

// PATCH /api/orders/:id/payment (called by payment service)
const updatePaymentStatus = async (req, res, next) => {
  try {
    // Secure server-to-server validation using shared internal key
    const internalKey = req.headers['x-internal-key'];
    const expectedKey = process.env.INTERNAL_SERVICE_SECRET || 'super_secret_s2s_token';
    if (internalKey !== expectedKey) {
      return res.status(403).json({ success: false, message: 'Forbidden - Internal service-to-service calls only' });
    }

    const { paymentStatus, paymentId } = req.body;
    const order = await orderService.updatePaymentStatus(req.params.id, paymentStatus, paymentId);
    res.status(200).json({ success: true, message: 'Payment status updated', data: { order } });
  } catch (error) {
    next(error);
  }
};

// GET /api/orders/admin/all (admin)
const getAllOrders = async (req, res, next) => {
  try {
    const { page = 1, limit = 20, status } = req.query;
    const result = await orderService.getAllOrders(Number(page), Number(limit), status);
    res.status(200).json({ success: true, message: 'All orders retrieved', data: result });
  } catch (error) {
    next(error);
  }
};

module.exports = { 
  createOrder, 
  getUserOrders, 
  getOrderById, 
  updateOrderStatus, 
  updatePaymentStatus, 
  getAllOrders,
  getSellerOrders,
  getSellerAnalytics,
  getAdminAnalytics
};
