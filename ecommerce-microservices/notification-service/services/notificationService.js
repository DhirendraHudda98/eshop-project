const Notification = require('../models/Notification');
const { getOrCreatePreferences } = require('./preferenceService');
const { sendEmail, templates: emailTemplates } = require('../config/mailer');
const { sendSMS, smsTemplates } = require('../config/sms');
const { sendPush, pushTemplates } = require('../config/push');
const { enqueueRetry } = require('../config/retryQueue');

// ── Event → Notification Type Mapping ────────────────────────────────────────

const EVENT_TYPE_MAP = {
  order_created: 'order_confirmation',
  payment_success: 'payment_success',
  payment_failed: 'payment_failed',
  delivery_update: (status) => {
    if (status === 'delivered') return 'order_delivered';
    if (status === 'shipped') return 'order_shipped';
    return 'order_confirmation';
  },
  otp: 'otp',
  offer: 'offer',
  system: 'general',
};

const resolveType = (eventType, metadata = {}) => {
  const val = EVENT_TYPE_MAP[eventType];
  if (typeof val === 'function') return val(metadata.status);
  return val || 'general';
};

// ── Subject Lines ─────────────────────────────────────────────────────────────

const getEmailSubject = (eventType, metadata = {}) => {
  const subjects = {
    order_created: `✅ Order Confirmed — #${metadata.orderNumber || ''}`,
    payment_success: `💳 Payment Successful — #${metadata.orderNumber || ''}`,
    payment_failed: `❌ Payment Failed — #${metadata.orderNumber || ''}`,
    delivery_update: `📦 Order Update — #${metadata.orderNumber || ''} (${metadata.status || ''})`,
    otp: `🔐 Your EShop OTP Code`,
    offer: `🎉 ${metadata.title || 'Special Offer for You!'}`,
    system: `📢 EShop Notification`,
  };
  return subjects[eventType] || 'EShop Notification';
};

// ── Title & Message Generators ────────────────────────────────────────────────

const getInAppContent = (eventType, metadata = {}) => {
  const configs = {
    order_created: {
      title: `Order Confirmed — #${metadata.orderNumber}`,
      message: `Your order #${metadata.orderNumber} for ₹${Number(metadata.totalAmount || 0).toFixed(2)} has been confirmed.`,
    },
    payment_success: {
      title: `Payment Successful`,
      message: `₹${Number(metadata.amount || metadata.totalAmount || 0).toFixed(2)} paid for order #${metadata.orderNumber}.`,
    },
    payment_failed: {
      title: `Payment Failed`,
      message: `Payment for order #${metadata.orderNumber} could not be processed. Please retry.`,
    },
    delivery_update: {
      title: `Order ${metadata.status === 'delivered' ? 'Delivered!' : 'Update'}`,
      message: `Order #${metadata.orderNumber} is now ${metadata.status}${metadata.trackingNumber ? ` (Tracking: ${metadata.trackingNumber})` : ''}.`,
    },
    otp: {
      title: `OTP Code: ${metadata.otp}`,
      message: `Your verification code is ${metadata.otp}. Valid for ${metadata.expiresMinutes || 5} minutes.`,
    },
    offer: {
      title: metadata.title || 'Special Offer!',
      message: metadata.description || (metadata.couponCode ? `Use code ${metadata.couponCode}` : 'Check out the latest deals!'),
    },
    system: {
      title: metadata.title || 'EShop Notification',
      message: metadata.message || 'You have a new notification.',
    },
  };
  return configs[eventType] || configs.system;
};

// ── Central Dispatcher ────────────────────────────────────────────────────────

/**
 * Dispatch a notification across all configured channels, respecting user preferences.
 *
 * @param {string} eventType       - 'order_created' | 'payment_success' | 'delivery_update' | 'otp' | 'offer' | 'system'
 * @param {Object} payload
 * @param {string} payload.userId  - The target user's ID
 * @param {string} [payload.email] - User's email address
 * @param {string} [payload.phone] - User's phone number (E.164)
 * @param {string} [payload.fcmToken] - User's FCM device token
 * @param {Object} [payload.metadata] - Event-specific data (orderNumber, totalAmount, otp, etc.)
 */
const dispatchNotification = async (eventType, payload) => {
  const { userId, email, phone, fcmToken, metadata = {} } = payload;

  if (!userId) {
    console.warn('[NotificationService] dispatchNotification called without userId — skipping');
    return null;
  }

  // Get user preferences (create defaults if first time)
  const prefs = await getOrCreatePreferences(userId);

  // Resolve display content
  const { title, message } = getInAppContent(eventType, metadata);
  const type = resolveType(eventType, metadata);

  // Build base notification document
  const notifData = {
    userId,
    eventType,
    type,
    title,
    message,
    recipientEmail: email || null,
    recipientPhone: phone || null,
    recipientFcmToken: fcmToken || null,
    metadata,
    status: 'pending',
  };

  // ── Send all channels in parallel (non-blocking failures) ──────────────────

  const [emailResult, smsResult, pushResult] = await Promise.allSettled([

    // ── EMAIL ──
    (async () => {
      if (!prefs.email.enabled) return { skipped: true, reason: 'pref_disabled' };
      if (!email) return { skipped: true, reason: 'no_email' };

      // Check per-event preference
      const emailEventPrefMap = {
        order_created: prefs.email.orderUpdates,
        payment_success: prefs.email.paymentAlerts,
        payment_failed: prefs.email.paymentAlerts,
        delivery_update: prefs.email.deliveryUpdates,
        otp: prefs.email.otp,
        offer: prefs.email.offers,
        system: true,
      };
      if (emailEventPrefMap[eventType] === false) return { skipped: true, reason: 'pref_event_disabled' };

      return sendEmail({
        to: email,
        subject: getEmailSubject(eventType, metadata),
        templateName: eventType,
        templateData: metadata,
      });
    })(),

    // ── SMS ──
    (async () => {
      if (!prefs.sms.enabled) return { skipped: true, reason: 'pref_disabled' };
      if (!phone) return { skipped: true, reason: 'no_phone' };

      const smsEventPrefMap = {
        order_created: prefs.sms.orderUpdates,
        payment_success: prefs.sms.orderUpdates,
        payment_failed: prefs.sms.orderUpdates,
        delivery_update: prefs.sms.deliveryUpdates,
        otp: prefs.sms.otp,
        offer: prefs.sms.offers,
        system: false,
      };
      if (smsEventPrefMap[eventType] === false) return { skipped: true, reason: 'pref_event_disabled' };

      const smsBody = smsTemplates[eventType]
        ? smsTemplates[eventType](metadata)
        : `EShop: ${message}`;

      return sendSMS({ to: phone, body: smsBody });
    })(),

    // ── PUSH ──
    (async () => {
      if (!prefs.push.enabled) return { skipped: true, reason: 'pref_disabled' };
      if (!fcmToken) return { skipped: true, reason: 'no_token' };

      const pushEventPrefMap = {
        order_created: prefs.push.orderTracking,
        payment_success: prefs.push.orderTracking,
        payment_failed: prefs.push.orderTracking,
        delivery_update: prefs.push.orderTracking,
        otp: false, // OTP via email/SMS only
        offer: prefs.push.offers,
        system: prefs.push.system,
      };
      if (pushEventPrefMap[eventType] === false) return { skipped: true, reason: 'pref_event_disabled' };

      const pushPayload = pushTemplates[eventType]
        ? pushTemplates[eventType](metadata)
        : { title, body: message, data: {} };

      return sendPush({ token: fcmToken, ...pushPayload });
    })(),
  ]);

  // ── Record delivery outcomes ───────────────────────────────────────────────

  const emailOk = emailResult.status === 'fulfilled' && !emailResult.value?.skipped;
  const smsOk = smsResult.status === 'fulfilled' && !smsResult.value?.skipped;
  const pushOk = pushResult.status === 'fulfilled' && !pushResult.value?.skipped;

  notifData.emailSent = emailOk;
  notifData.emailError = emailResult.status === 'rejected' ? emailResult.reason?.message : undefined;
  notifData.smsSent = smsOk;
  notifData.smsError = smsResult.status === 'rejected' ? smsResult.reason?.message : undefined;
  notifData.pushSent = pushOk;
  notifData.pushError = pushResult.status === 'rejected' ? pushResult.reason?.message : undefined;

  // Determine overall status
  const anyFailure = emailResult.status === 'rejected' ||
    smsResult.status === 'rejected' ||
    pushResult.status === 'rejected';

  const allSentOrSkipped = !anyFailure;

  notifData.status = allSentOrSkipped ? 'sent' : 'retrying';
  if (!allSentOrSkipped) {
    notifData.retryCount = 0;
    notifData.nextRetryAt = new Date(Date.now() + 60_000); // retry in 1m
  }

  // Save notification to database (always — it's the in-app feed)
  const notification = await Notification.create(notifData);

  // Enqueue for retry if any channel failed
  if (!allSentOrSkipped) {
    enqueueRetry(notification._id);
  }

  return notification;
};

// ── In-App Notification Queries ───────────────────────────────────────────────

const getUserNotifications = async (userId, page = 1, limit = 20) => {
  const skip = (page - 1) * limit;
  const [notifications, total, unreadCount] = await Promise.all([
    Notification.find({ userId }).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Notification.countDocuments({ userId }),
    Notification.countDocuments({ userId, isRead: false }),
  ]);
  return { notifications, total, unreadCount, page, totalPages: Math.ceil(total / limit) };
};

const markAsRead = async (notificationId, userId) => {
  const notification = await Notification.findOneAndUpdate(
    { _id: notificationId, userId },
    { isRead: true },
    { new: true }
  );
  if (!notification) {
    const err = new Error('Notification not found');
    err.statusCode = 404;
    throw err;
  }
  return notification;
};

const markAllAsRead = async (userId) => {
  await Notification.updateMany({ userId, isRead: false }, { isRead: true });
};

const deleteNotification = async (notificationId, userId) => {
  const notification = await Notification.findOneAndDelete({ _id: notificationId, userId });
  if (!notification) {
    const err = new Error('Notification not found');
    err.statusCode = 404;
    throw err;
  }
  return notification;
};

// Legacy wrappers kept for backward compatibility with existing order-service calls
const sendOrderConfirmation = (data) =>
  dispatchNotification('order_created', {
    userId: data.userId,
    email: data.email,
    phone: data.phone,
    metadata: {
      orderId: data.orderId,
      orderNumber: data.orderNumber,
      totalAmount: data.totalAmount,
      items: data.items || [],
      shippingAddress: data.shippingAddress,
    },
  });

const sendShippingNotification = (data) =>
  dispatchNotification('delivery_update', {
    userId: data.userId,
    email: data.email,
    phone: data.phone,
    metadata: {
      orderId: data.orderId,
      orderNumber: data.orderNumber,
      status: 'shipped',
      trackingNumber: data.trackingInfo,
    },
  });

module.exports = {
  dispatchNotification,
  getUserNotifications,
  markAsRead,
  markAllAsRead,
  deleteNotification,
  // Legacy
  sendOrderConfirmation,
  sendShippingNotification,
};
