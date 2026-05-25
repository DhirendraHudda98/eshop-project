const express = require('express');
const { body } = require('express-validator');
const productController = require('../controllers/productController');
const { authenticate, authorizeAdmin, authorizeSellerOrAdmin } = require('../middlewares/auth');

const router = express.Router();

const productValidation = [
  body('name').trim().notEmpty().withMessage('Name is required'),
  body('description').trim().notEmpty().withMessage('Description is required'),
  body('price').isFloat({ min: 0 }).withMessage('Price must be a positive number'),
  body('category').notEmpty().withMessage('Category is required'),
  body('stock').isInt({ min: 0 }).withMessage('Stock must be a non-negative integer'),
];

// Public routes
router.get('/', productController.getAllProducts);
router.get('/categories', productController.getCategories);
router.get('/:id', productController.getProductById);

// Authenticated user routes
router.post('/:id/reviews', authenticate, productController.addReview);

// Admin & Seller routes
router.post('/', authenticate, authorizeSellerOrAdmin, productValidation, productController.createProduct);
router.put('/:id', authenticate, authorizeSellerOrAdmin, productController.updateProduct);
router.delete('/:id', authenticate, authorizeSellerOrAdmin, productController.deleteProduct);

// Internal service route (used by order-service to decrement stock)
router.patch('/:id/stock', authenticate, productController.updateStock);

module.exports = router;
