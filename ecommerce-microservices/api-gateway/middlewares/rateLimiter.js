const rateLimit = require('express-rate-limit');

/**
 * Custom handler to return standardized production-level JSON error payloads
 */
const limitReachedHandler = (message, code) => {
  return (req, res, next, options) => {
    res.status(options.statusCode).json({
      success: false,
      error: {
        code: code || 'TOO_MANY_REQUESTS',
        message: message || 'Too many requests. Please try again later.',
        retryAfter: res.getHeader('Retry-After') ? `${res.getHeader('Retry-After')}s` : 'Unknown',
      },
    });
  };
};

// General rate limiter across the whole Gateway
const generalLimiter = rateLimit({
  windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000, // 15 minutes default
  max: process.env.NODE_ENV === 'development' ? 10000 : (Number(process.env.RATE_LIMIT_MAX) || 100), 
  standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
  legacyHeaders: false, // Disable the `X-RateLimit-*` headers
  statusCode: 429,
  handler: limitReachedHandler(
    'Too many requests from this IP. Please wait before trying again.',
    'RATE_LIMIT_EXCEEDED'
  ),
});

// Stricter rate limiter for authentication, SMS, and OTP routes
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes window
  max: process.env.NODE_ENV === 'development' ? 1000 : 20, 
  standardHeaders: true,
  legacyHeaders: false,
  statusCode: 429,
  handler: limitReachedHandler(
    'Too many authentication or OTP verification attempts. Please try again in 15 minutes.',
    'AUTH_RATE_LIMIT_EXCEEDED'
  ),
});

module.exports = { generalLimiter, authLimiter };
