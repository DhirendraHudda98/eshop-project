const mongoose = require('mongoose');

/**
 * Notification Log Schema
 * Stores every notification dispatched — in-app, email, SMS, push.
 * Acts as the audit log and in-app notification feed.
 */
const notificationSchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: true,
      index: true,
    },

    // What triggered this notification
    eventType: {
      type: String,
      enum: [
        'order_created',
        'payment_success',
        'payment_failed',
        'delivery_update',
        'otp',
        'offer',
        'system',
      ],
      required: true,
      index: true,
    },

    // Category for UI display
    type: {
      type: String,
      enum: [
        'order_confirmation',
        'order_shipped',
        'order_delivered',
        'payment_success',
        'payment_failed',
        'otp',
        'offer',
        'general',
      ],
      required: true,
    },

    title: { type: String, required: true },
    message: { type: String, required: true },

    // Recipient details (stored for delivery tracking)
    recipientEmail: { type: String },
    recipientPhone: { type: String },
    recipientFcmToken: { type: String },

    // In-app read state
    isRead: { type: Boolean, default: false },

    // Rich metadata (order details, tracking info, etc.)
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },

    // ── Channel Delivery Tracking ──────────────────────────────
    emailSent: { type: Boolean, default: false },
    emailError: { type: String },

    smsSent: { type: Boolean, default: false },
    smsError: { type: String },

    pushSent: { type: Boolean, default: false },
    pushError: { type: String },

    // ── Retry Logic ──────────────────────────────────────────────
    retryCount: { type: Number, default: 0 },
    nextRetryAt: { type: Date },
    status: {
      type: String,
      enum: ['pending', 'sent', 'partial', 'failed', 'retrying'],
      default: 'pending',
    },
  },
  {
    timestamps: true,
    // Auto-expire notifications after 90 days
    expireAfterSeconds: 90 * 24 * 60 * 60,
  }
);

// Compound indexes for efficient querying
notificationSchema.index({ userId: 1, createdAt: -1 });
notificationSchema.index({ userId: 1, isRead: 1 });
notificationSchema.index({ status: 1, nextRetryAt: 1 }); // for retry queue

module.exports = mongoose.model('Notification', notificationSchema);
