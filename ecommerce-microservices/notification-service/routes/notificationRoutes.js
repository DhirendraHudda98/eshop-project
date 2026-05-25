const express = require('express');
const controller = require('../controllers/notificationController');
const { authenticate } = require('../middlewares/auth');

const router = express.Router();

// ── Internal Service-to-Service Event Endpoint ────────────────────────────────
// Called by order-service, payment-service, auth-service — no user JWT needed.
// Protected by INTERNAL_API_SECRET header check.
const internalAuth = (req, res, next) => {
  const secret = req.headers['x-internal-secret'];
  if (!secret || secret !== process.env.INTERNAL_API_SECRET) {
    return res.status(401).json({
      success: false,
      message: 'Unauthorized internal call — invalid or missing x-internal-secret header',
    });
  }
  next();
};

router.post('/internal/event', internalAuth, controller.receiveEvent);

// ── Legacy service-to-service routes (kept for backward compatibility) ─────────
router.post('/order', controller.sendOrderNotification);
router.post('/shipping', controller.sendShippingNotification);

// ── User Notification Preferences ────────────────────────────────────────────
router.get('/preferences', authenticate, controller.getPreferences);
router.put('/preferences', authenticate, controller.updatePreferences);

// ── User Notification Feed ────────────────────────────────────────────────────
router.get('/', authenticate, controller.getUserNotifications);
router.patch('/read-all', authenticate, controller.markAllAsRead);
router.patch('/:id/read', authenticate, controller.markAsRead);
router.delete('/:id', authenticate, controller.deleteNotification);

module.exports = router;
