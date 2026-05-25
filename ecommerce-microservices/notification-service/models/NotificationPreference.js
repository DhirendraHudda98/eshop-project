const mongoose = require('mongoose');

/**
 * NotificationPreference Schema
 * Stores per-user opt-in/opt-out settings for each channel and event type.
 * Defaults: everything enabled.
 */
const preferenceSchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },

    email: {
      enabled: { type: Boolean, default: true },
      orderUpdates: { type: Boolean, default: true },
      paymentAlerts: { type: Boolean, default: true },
      deliveryUpdates: { type: Boolean, default: true },
      otp: { type: Boolean, default: true }, // OTP email always recommended
      offers: { type: Boolean, default: true },
    },

    sms: {
      enabled: { type: Boolean, default: true },
      orderUpdates: { type: Boolean, default: true },
      deliveryUpdates: { type: Boolean, default: true },
      otp: { type: Boolean, default: true }, // OTP SMS always recommended
      offers: { type: Boolean, default: false },
    },

    push: {
      enabled: { type: Boolean, default: true },
      orderTracking: { type: Boolean, default: true },
      offers: { type: Boolean, default: true },
      system: { type: Boolean, default: true },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('NotificationPreference', preferenceSchema);
