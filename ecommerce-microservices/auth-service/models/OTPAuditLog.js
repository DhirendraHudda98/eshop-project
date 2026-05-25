const mongoose = require('mongoose');

/**
 * OTP Audit Log Schema
 * Full audit trail of every OTP action — sent, verified, failed, suspicious, locked.
 * Auto-purged after 90 days via TTL index.
 */
const otpAuditLogSchema = new mongoose.Schema(
  {
    // Who triggered this event
    identifier: {
      type: String,
      required: true,
      index: true,
    },

    // OTP flow type
    type: {
      type: String,
      enum: ['login', 'signup', 'password_reset'],
    },

    // What happened
    event: {
      type: String,
      enum: [
        'otp_sent',
        'otp_verified',
        'otp_failed',        // Wrong OTP entered
        'otp_expired',       // OTP not found / expired
        'otp_max_attempts',  // Exceeded attempt limit
        'account_locked',    // User locked after too many failures
        'suspicious_activity', // Multiple IPs for same identifier
        'rate_limit_ip',     // IP was rate-limited
        'rate_limit_phone',  // Phone/email was rate-limited
        'trusted_device_issued',
        'trusted_device_used',
        'resend_requested',
        'cooldown_blocked',
      ],
      required: true,
      index: true,
    },

    // Request context
    ipAddress: { type: String },
    userAgent: { type: String },
    channel: { type: String, enum: ['sms', 'email', 'unknown'], default: 'unknown' },

    // Extra details specific to the event
    metadata: {
      attemptsLeft: Number,
      lockDurationMinutes: Number,
      uniqueIpCount: Number,
      reason: String,
      isNewUser: Boolean,
    },

    // Auto-purge after 90 days
    purgeAt: {
      type: Date,
      default: () => new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
    },
  },
  { timestamps: true }
);

otpAuditLogSchema.index({ purgeAt: 1 }, { expireAfterSeconds: 0 });
otpAuditLogSchema.index({ identifier: 1, createdAt: -1 });

module.exports = mongoose.model('OTPAuditLog', otpAuditLogSchema);
