const notificationService = require('../services/notificationService');
const preferenceService = require('../services/preferenceService');

// ── Internal Event Receiver ───────────────────────────────────────────────────

/**
 * POST /api/internal/event
 * Called by other microservices (order-service, payment-service, auth-service).
 * Validates the internal secret, then dispatches the notification.
 */
const receiveEvent = async (req, res, next) => {
  try {
    const { eventType, userId, email, phone, fcmToken, metadata = {} } = req.body;

    if (!eventType || !userId) {
      return res.status(400).json({
        success: false,
        message: 'eventType and userId are required',
      });
    }

    const VALID_EVENTS = [
      'order_created', 'payment_success', 'payment_failed',
      'delivery_update', 'otp', 'offer', 'system',
    ];
    if (!VALID_EVENTS.includes(eventType)) {
      return res.status(400).json({
        success: false,
        message: `Invalid eventType. Must be one of: ${VALID_EVENTS.join(', ')}`,
      });
    }

    // Dispatch asynchronously — don't block the calling service
    notificationService
      .dispatchNotification(eventType, { userId, email, phone, fcmToken, metadata })
      .catch((err) => console.error('[NotificationService] Async dispatch error:', err.message));

    // Immediately respond so the caller isn't blocked
    return res.status(202).json({
      success: true,
      message: 'Notification event accepted and queued for dispatch',
    });
  } catch (error) {
    next(error);
  }
};

// ── User-Facing Endpoints ─────────────────────────────────────────────────────

// GET /api/notifications
const getUserNotifications = async (req, res, next) => {
  try {
    const { page = 1, limit = 20, unreadOnly } = req.query;
    const userId = req.user.id || req.headers['x-user-id'];
    const result = await notificationService.getUserNotifications(userId, Number(page), Number(limit));
    res.status(200).json({ success: true, message: 'Notifications retrieved', data: result });
  } catch (error) {
    next(error);
  }
};

// PATCH /api/notifications/:id/read
const markAsRead = async (req, res, next) => {
  try {
    const userId = req.user.id || req.headers['x-user-id'];
    const notification = await notificationService.markAsRead(req.params.id, userId);
    res.status(200).json({ success: true, message: 'Notification marked as read', data: { notification } });
  } catch (error) {
    next(error);
  }
};

// PATCH /api/notifications/read-all
const markAllAsRead = async (req, res, next) => {
  try {
    const userId = req.user.id || req.headers['x-user-id'];
    await notificationService.markAllAsRead(userId);
    res.status(200).json({ success: true, message: 'All notifications marked as read', data: null });
  } catch (error) {
    next(error);
  }
};

// DELETE /api/notifications/:id
const deleteNotification = async (req, res, next) => {
  try {
    const userId = req.user.id || req.headers['x-user-id'];
    await notificationService.deleteNotification(req.params.id, userId);
    res.status(200).json({ success: true, message: 'Notification deleted', data: null });
  } catch (error) {
    next(error);
  }
};

// ── Preferences ───────────────────────────────────────────────────────────────

// GET /api/notifications/preferences
const getPreferences = async (req, res, next) => {
  try {
    const userId = req.user.id || req.headers['x-user-id'];
    const prefs = await preferenceService.getOrCreatePreferences(userId);
    res.status(200).json({ success: true, message: 'Preferences retrieved', data: { preferences: prefs } });
  } catch (error) {
    next(error);
  }
};

// PUT /api/notifications/preferences
const updatePreferences = async (req, res, next) => {
  try {
    const userId = req.user.id || req.headers['x-user-id'];
    const prefs = await preferenceService.updatePreferences(userId, req.body);
    res.status(200).json({ success: true, message: 'Preferences updated', data: { preferences: prefs } });
  } catch (error) {
    next(error);
  }
};

// Legacy handlers (backward compat)
const sendOrderNotification = async (req, res, next) => {
  try {
    const notification = await notificationService.sendOrderConfirmation(req.body);
    res.status(201).json({ success: true, message: 'Notification sent', data: { notification } });
  } catch (error) {
    next(error);
  }
};

const sendShippingNotification = async (req, res, next) => {
  try {
    const notification = await notificationService.sendShippingNotification(req.body);
    res.status(201).json({ success: true, message: 'Shipping notification sent', data: { notification } });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  receiveEvent,
  getUserNotifications,
  markAsRead,
  markAllAsRead,
  deleteNotification,
  getPreferences,
  updatePreferences,
  sendOrderNotification,
  sendShippingNotification,
};
