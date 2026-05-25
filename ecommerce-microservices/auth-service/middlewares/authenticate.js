const jwt = require('jsonwebtoken');

// Validate required environment variables at startup
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  console.error('[AuthService] FATAL: JWT_SECRET environment variable is not set!');
  process.exit(1);
}

/**
 * Authentication Middleware for Auth Service
 * Supports both:
 * 1. API Gateway pre-authentication via x-user-id headers
 * 2. Direct JWT token verification for service-to-service calls
 */
const authenticate = (req, res, next) => {
  try {
    // First, check for API Gateway authentication headers (preferred in production)
    const gatewayUserId = req.headers['x-user-id'];
    if (gatewayUserId && gatewayUserId.trim() !== '') {
      req.user = {
        id: gatewayUserId.trim(),
        userId: gatewayUserId.trim(),
        role: req.headers['x-user-role'] || 'user',
        email: req.headers['x-user-email'] || '',
      };
      console.log(`[AuthService] ✓ Authentication via Gateway headers. User: ${gatewayUserId}`);
      return next();
    }

    // Log when gateway headers are empty (debug info)
    if (req.headers['x-user-id'] !== undefined) {
      console.warn(`[AuthService] ⚠ x-user-id header present but empty. Will attempt JWT verification.`);
    }

    // Fallback: Verify JWT token directly (for direct service-to-service calls)
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      console.warn(`[AuthService] ⚠ No valid authentication found. No x-user-id header and no Bearer token.`);
      return res.status(401).json({
        success: false,
        message: 'Access denied. No token provided.',
      });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = {
      id: decoded.id || decoded.userId,
      userId: decoded.id || decoded.userId,
      role: decoded.role || 'user',
      email: decoded.email || '',
    };
    console.log(`[AuthService] ✓ Authentication via JWT token. User: ${req.user.id}`);
    next();
  } catch (error) {
    console.error(`[AuthService] ✗ Authentication failed:`, error.message);
    return res.status(401).json({
      success: false,
      message: 'Invalid or expired token.',
    });
  }
};

module.exports = { authenticate };
