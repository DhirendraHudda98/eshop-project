const express = require('express');
const paymentController = require('../controllers/paymentController');
const { authenticate } = require('../middlewares/auth');

const router = express.Router();

// --- PUBLIC & SIMULATION ROUTES ---
// Stripe Webhook Endpoint (Stripe calls this, no JWT)
router.post('/webhook', paymentController.stripeWebhook);

// Mock Gateway Checkout Redirect Page (for local browser test, no JWT)
router.get('/mock-checkout/:sessionId', paymentController.renderMockCheckout);

// Mock Gateway Webhook Callback Trigger (called by mock HTML page, no JWT)
router.post('/mock-trigger', paymentController.mockTrigger);

// --- PROTECTED ROUTES (Requires User Authentication JWT) ---
router.use(authenticate);

// Create checkout session (Stripe or Mock)
router.post('/create', paymentController.createSession);

// Get payment log details by Order ID
router.get('/order/:orderId', paymentController.getPaymentDetails);

// Request a refund for an existing payment
router.post('/:paymentId/refund', paymentController.refundPayment);

module.exports = router;
