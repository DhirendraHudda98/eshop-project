const axios = require('axios');

/**
 * Email OTP Service
 *
 * Sends OTP via the notification-service using the internal event bus.
 * Falls back to console logging in development mode.
 */

const NOTIF_URL       = process.env.NOTIFICATION_SERVICE_URL || 'http://localhost:3006';
const INTERNAL_SECRET = process.env.INTERNAL_API_SECRET      || 'eshop_internal_secret_2024_changeme';

const OTP_SUBJECT_MAP = {
  login:          '🔐 Your EShop Login Code',
  signup:         '🎉 Welcome to EShop — Verify Your Email',
  password_reset: '🔑 EShop Password Reset Code',
};

/**
 * Send an OTP via email through the notification-service.
 *
 * @param {Object} opts
 * @param {string} opts.identifier - Email address (or phone if SMS failed)
 * @param {string} opts.otp        - 6-digit plain OTP (NOT the hash)
 * @param {string} opts.type       - 'login' | 'signup' | 'password_reset'
 * @param {string} [opts.userId]   - MongoDB user ID (if known)
 */
const sendEmailOTP = async ({ identifier, otp, type, userId }) => {
  const isEmail = identifier.includes('@');

  // ── Development Simulation ─────────────────────────────────────────────────
  if (process.env.NODE_ENV !== 'production') {
    const bar = '═'.repeat(52);
    console.log(`\n╔${bar}╗`);
    console.log(`║  📧 EMAIL OTP SIMULATION — ${new Date().toISOString().slice(0, 19).replace('T', ' ')}  ║`);
    console.log(`╠${bar}╣`);
    console.log(`║  To:      ${(isEmail ? identifier : 'N/A (SMS used phone)').padEnd(42)}║`);
    console.log(`║  Type:    ${type.replace('_', ' ').padEnd(42)}║`);
    console.log(`║  OTP:     ${otp.padEnd(42)}║`);
    console.log(`║  Valid:   5 minutes${''.padEnd(33)}║`);
    console.log(`╚${bar}╝\n`);
    return { provider: 'ConsoleMock', success: true };
  }

  // ── Production: delegate to notification-service ───────────────────────────
  const payload = {
    eventType: 'otp',
    userId: userId || identifier,   // notification-service needs a userId
    email: isEmail ? identifier : undefined,
    metadata: {
      otp,
      type,
      expiresMinutes: Math.floor(parseInt(process.env.OTP_TTL_SECONDS || '300') / 60),
      subject: OTP_SUBJECT_MAP[type] || '🔐 Your EShop OTP Code',
    },
  };

  await axios.post(
    `${NOTIF_URL}/api/internal/event`,
    payload,
    {
      timeout: 4000,
      headers: { 'x-internal-secret': INTERNAL_SECRET },
    }
  );

  return { provider: 'NotificationService', success: true };
};

module.exports = { sendEmailOTP };
