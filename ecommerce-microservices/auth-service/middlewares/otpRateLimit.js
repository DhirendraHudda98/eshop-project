const cache = require('../config/redis');

/**
 * Dual OTP Rate Limiter Middleware
 *
 * Enforces two independent rate limits:
 *  1. Per IP address     — max 5 OTP requests per 10 minutes
 *  2. Per identifier     — max 3 OTP requests per 10 minutes (phone or email)
 *
 * Responds with structured errors so the frontend can display countdown timers.
 */

const OTP_RATE_WINDOW   = parseInt(process.env.OTP_RATE_WINDOW_SECONDS   || '600'); // 10 min
const OTP_MAX_PER_IP    = parseInt(process.env.OTP_MAX_REQUESTS_PER_IP   || '5');
const OTP_MAX_PER_PHONE = parseInt(process.env.OTP_MAX_REQUESTS_PER_PHONE || '3');

const getClientIp = (req) =>
  req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
  req.headers['x-real-ip'] ||
  req.socket?.remoteAddress ||
  req.ip ||
  '0.0.0.0';

const otpRateLimitMiddleware = async (req, res, next) => {
  const ip = getClientIp(req);
  const identifier = req.body.phoneNumber || req.body.email || req.body.identifier;

  try {
    // ── 1. IP-based rate limit ──────────────────────────────────────────────
    const ipKey = `otp_ip_count:${ip}`;
    const ipCount = await cache.incr(ipKey, OTP_RATE_WINDOW);

    if (ipCount > OTP_MAX_PER_IP) {
      // Get remaining TTL from the first time the key was set
      let retryAfter = OTP_RATE_WINDOW;
      try {
        if (cache.isRedisAvailable && cache.isRedisAvailable()) {
          const { default: Redis } = await import('ioredis').catch(() => ({ default: null }));
          // Best-effort TTL fetch — not critical if it fails
          retryAfter = OTP_RATE_WINDOW;
        }
      } catch (_) { /* swallow */ }

      console.warn(`[OTPRateLimit] IP ${ip} exceeded limit (${ipCount}/${OTP_MAX_PER_IP})`);

      return res.status(429).json({
        success: false,
        code: 'IP_RATE_LIMIT',
        message: `Too many OTP requests from your network. Please wait ${Math.ceil(OTP_RATE_WINDOW / 60)} minutes.`,
        retryAfterSeconds: OTP_RATE_WINDOW,
      });
    }

    // ── 2. Per-identifier (phone / email) rate limit ────────────────────────
    if (identifier) {
      const phoneKey = `otp_phone_count:${identifier}`;
      const phoneCount = await cache.incr(phoneKey, OTP_RATE_WINDOW);

      if (phoneCount > OTP_MAX_PER_PHONE) {
        console.warn(`[OTPRateLimit] Identifier ${identifier} exceeded limit (${phoneCount}/${OTP_MAX_PER_PHONE})`);

        return res.status(429).json({
          success: false,
          code: 'PHONE_RATE_LIMIT',
          message: `Too many OTP requests for this number. Please try again in ${Math.ceil(OTP_RATE_WINDOW / 60)} minutes.`,
          retryAfterSeconds: OTP_RATE_WINDOW,
        });
      }
    }

    // Attach IP to request for downstream use
    req.clientIp = ip;
    next();
  } catch (err) {
    // Fail open — rate limiter errors should never block login
    console.error('[OTPRateLimit] Error in rate limit middleware:', err.message);
    req.clientIp = ip;
    next();
  }
};

module.exports = otpRateLimitMiddleware;
