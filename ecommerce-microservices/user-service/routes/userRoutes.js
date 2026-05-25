const express = require('express');
const { body } = require('express-validator');
const userController = require('../controllers/userController');
const { authenticate, authorizeAdmin } = require('../middlewares/auth');

const router = express.Router();

// Validation rules
const registerValidation = [
  body('name').trim().isLength({ min: 2 }).withMessage('Name must be at least 2 characters'),
  body('email').isEmail().normalizeEmail().withMessage('Please provide a valid email'),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
];

const loginValidation = [
  body('email').isEmail().normalizeEmail().withMessage('Please provide a valid email'),
  body('password').notEmpty().withMessage('Password is required'),
];

// Public routes
router.post('/register', registerValidation, userController.register);
router.post('/login', loginValidation, userController.login);

// Public 2FA Login Verification routes
router.post('/2fa/login/sms/send', userController.sendLoginSMS);
router.post('/2fa/login/verify', userController.verify2FALogin);

// Protected routes (Requires full authentication)
router.get('/profile', authenticate, userController.getProfile);
router.put('/profile', authenticate, userController.updateProfile);

// Phone verification (Requires authentication)
router.post('/phone/otp/send', authenticate, userController.sendPhoneOTP);
router.post('/phone/otp/verify', authenticate, userController.verifyPhoneOTP);

// 2FA Management (Requires authentication)
router.post('/2fa/setup', authenticate, userController.setup2FA);
router.post('/2fa/enable', authenticate, userController.enable2FA);
router.post('/2fa/disable', authenticate, userController.disable2FA);

// Admin routes
router.get('/', authenticate, authorizeAdmin, userController.getAllUsers);
router.patch('/:id/status', authenticate, authorizeAdmin, userController.updateUserStatus);
router.put('/:id/role', authenticate, authorizeAdmin, userController.updateUserRole);

// Seller self-elevation route
router.post('/seller/register', authenticate, userController.registerAsSeller);

// Internal service-to-service route (used by other microservices)
router.get('/:id', authenticate, userController.getUserById);

module.exports = router;
