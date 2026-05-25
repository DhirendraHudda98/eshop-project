const jwt = require('jsonwebtoken');

// Verify JWT token middleware
// Supports both direct JWT tokens and API Gateway pre-authenticated requests
const authenticate = (req, res, next) => {
  try {
    // First, try to get user from API Gateway headers (if coming through gateway)
    const userId = req.headers['x-user-id'];
    const userRole = req.headers['x-user-role'];
    const userEmail = req.headers['x-user-email'];

    // Check if user was pre-authenticated by API Gateway
    // Important: Check that userId is not empty string (which is falsy but shouldn't be trusted)
    if (userId && userId.trim() !== '') {
      // Request is already authenticated by API Gateway
      req.user = {
        id: userId,
        userId: userId,
        role: userRole || 'user',
        email: userEmail || '',
      };
      console.log(`[UserService] ✓ Authentication via Gateway headers. User: ${userId}`);
      return next();
    }

    // Log when gateway headers are empty (debug info)
    if (req.headers['x-user-id'] !== undefined) {
      console.warn(`[UserService] ⚠ x-user-id header present but empty. Will attempt JWT verification.`);
    }

    // Fallback: Verify JWT token directly (for direct service-to-service calls)
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      console.warn(`[UserService] ⚠ No valid authentication found. No x-user-id header and no Bearer token.`);
      return res.status(401).json({
        success: false,
        message: 'Access denied. No token provided.',
      });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;
    console.log(`[UserService] ✓ Authentication via JWT token. User: ${decoded.id}`);
    next();
  } catch (error) {
    console.error(`[UserService] ✗ Authentication failed:`, error.message);
    return res.status(401).json({
      success: false,
      message: 'Invalid or expired token.',
    });
  }
};

// Admin-only middleware
const authorizeAdmin = (req, res, next) => {
  if (req.user && req.user.role === 'admin') {
    return next();
  }
  return res.status(403).json({
    success: false,
    message: 'Access denied. Admin privileges required.',
  });
};

module.exports = { authenticate, authorizeAdmin };
