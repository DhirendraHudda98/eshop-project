const cache = require('../config/redis');
const OTPAuditLog = require('../models/OTPAuditLog');

/**
 * Suspicious Activity Detection Middleware
 *
 * Detects and logs patterns that suggest abuse or account takeover:
 *  - ≥ 3 unique IPs requesting OTP for the same identifier in 10 minutes
 *
 * This middleware does NOT block — it only flags and logs.
 * Blocking is reserved for the rate limiter to avoid false positives
 * (e.g. mobile users switching between WiFi and cellular).
 */

const OTP_RATE_WINDOW = parseInt(process.env.OTP_RATE_WINDOW_SECONDS || '600');
const SUSPICIOUS_IP_THRESHOLD = 3; // Flag if ≥ 3 unique IPs in window

const getClientIp = (req) =>
  req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
  req.headers['x-real-ip'] ||
  req.socket?.remoteAddress ||
  req.ip ||
  '0.0.0.0';

const suspiciousActivityMiddleware = async (req, res, next) => {
  const identifier = req.body.phoneNumber || req.body.email || req.body.identifier;
  const ip = req.clientIp || getClientIp(req); // otpRateLimit middleware sets this

  if (!identifier) return next();

  try {
    // Track unique IPs for this identifier in a Redis set
    const ipSetKey = `otp_ips:${identifier}`;

    if (cache.isRedisAvailable && cache.isRedisAvailable()) {
      // Use Redis directly for set operations
      const redis = require('../config/redis');

      // We'll simulate set behavior using a serialized JSON array in regular cache
      const existingJson = await cache.get(ipSetKey);
      const ipSet = existingJson ? JSON.parse(existingJson) : [];

      if (!ipSet.includes(ip)) {
        ipSet.push(ip);
        await cache.set(ipSetKey, JSON.stringify(ipSet), OTP_RATE_WINDOW);
      }

      const uniqueIpCount = ipSet.length;

      if (uniqueIpCount >= SUSPICIOUS_IP_THRESHOLD) {
        // Log suspicious activity — async, non-blocking
        OTPAuditLog.create({
          identifier,
          type: req.body.type || 'login',
          event: 'suspicious_activity',
          ipAddress: ip,
          userAgent: req.headers['user-agent'],
          metadata: {
            uniqueIpCount,
            reason: `${uniqueIpCount} unique IPs requested OTP for same identifier in ${OTP_RATE_WINDOW / 60} minutes`,
          },
        }).catch((err) => console.error('[SuspiciousActivity] Failed to log:', err.message));

        console.warn(
          `[SuspiciousActivity] ⚠️  ${uniqueIpCount} unique IPs for identifier "${identifier}" — flagged`
        );

        // Attach flag — controller can use this for extra verification steps
        req.suspiciousActivity = true;
        req.uniqueIpCount = uniqueIpCount;
      }
    } else {
      // In-memory fallback: simple single-process tracking
      const existingJson = await cache.get(ipSetKey);
      const ipSet = existingJson ? JSON.parse(existingJson) : [];
      if (!ipSet.includes(ip)) {
        ipSet.push(ip);
        await cache.set(ipSetKey, JSON.stringify(ipSet), OTP_RATE_WINDOW);
      }
    }
  } catch (err) {
    // Fail open — suspicious activity detection must never block login
    console.error('[SuspiciousActivity] Error:', err.message);
  }

  next();
};

module.exports = suspiciousActivityMiddleware;
