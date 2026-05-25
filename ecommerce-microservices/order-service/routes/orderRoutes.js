const express = require('express');
const { body } = require('express-validator');
const orderController = require('../controllers/orderController');
const { authenticate, authorizeAdmin, authorizeSellerOrAdmin } = require('../middlewares/auth');

const router = express.Router();

const orderValidation = [
  body('items').isArray({ min: 1 }).withMessage('Order must have at least one item'),
  body('items.*.productId').notEmpty().withMessage('Product ID is required'),
  body('items.*.quantity').isInt({ min: 1 }).withMessage('Quantity must be at least 1'),
  body('items.*.price').isFloat({ min: 0 }).withMessage('Price must be a positive number'),
  body('shippingAddress.street').notEmpty().withMessage('Street is required'),
  body('shippingAddress.city').notEmpty().withMessage('City is required'),
  body('shippingAddress.country').notEmpty().withMessage('Country is required'),
];

// Internal route (called by payment-service)
router.patch('/:id/payment', orderController.updatePaymentStatus);

// All other routes require authentication
router.use(authenticate);

// User routes
router.post('/', orderValidation, orderController.createOrder);
router.get('/', orderController.getUserOrders);
router.get('/:id', orderController.getOrderById);

// Seller routes
router.get('/seller/all', authorizeSellerOrAdmin, orderController.getSellerOrders);
router.get('/seller/analytics', authorizeSellerOrAdmin, orderController.getSellerAnalytics);

// Admin routes
router.get('/admin/all', authorizeAdmin, orderController.getAllOrders);
router.get('/admin/analytics', authorizeAdmin, orderController.getAdminAnalytics);
router.patch('/:id/status', authorizeSellerOrAdmin, orderController.updateOrderStatus);

module.exports = router;
