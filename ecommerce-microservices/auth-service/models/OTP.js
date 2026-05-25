const mongoose = require('mongoose');

/**
 * Enhanced OTP Schema
 * Supports login, signup, and password_reset flows.
 * Identifier is generalized — can be phone number OR email.
 */
const otpSchema = new mongoose.Schema(
  {
    // Generalized identifier — phone (+919876543210) or email (user@example.com)
    identifier: {
      type: String,
      required: true,
      index: true,
    },

    // OTP purpose — prevents cross-flow reuse
    type: {
      type: String,
      enum: ['login', 'signup', 'password_reset'],
      required: true,
      index: true,
    },

    // Delivery channel
    channel: {
      type: String,
      enum: ['sms', 'email'],
      default: 'sms',
    },

    // bcrypt-hashed OTP (never store plain OTP)
    otpHash: {
      type: String,
      required: true,
    },

    expiresAt: {
      type: Date,
      required: true,
      index: true,
    },

    // Track wrong attempts for this OTP record
    attempts: {
      type: Number,
      default: 0,
    },

    // Which IP requested this OTP
    requestedFromIp: {
      type: String,
    },
  },
  { timestamps: true }
);

// Compound index for fast lookups
otpSchema.index({ identifier: 1, type: 1 });

// TTL index — MongoDB auto-purges expired records
otpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('OTP', otpSchema);
