const jwt = require('jsonwebtoken');

/**
 * Authenticate middleware.
 * Supports two modes:
 * 1. Direct JWT in Authorization header (when called without gateway).
 * 2. x-user-id / x-user-role / x-user-email headers injected by API Gateway.
 */
const authenticate = (req, res, next) => {
  try {
    // Mode 2: Gateway-forwarded context (preferred in production)
    const gatewayUserId = req.headers['x-user-id'];
    if (gatewayUserId) {
      req.user = {
        id: gatewayUserId,
        role: req.headers['x-user-role'] || 'user',
        email: req.headers['x-user-email'] || '',
      };
      return next();
    }

    // Mode 1: Direct JWT
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ success: false, message: 'Access denied. No token provided.' });
    }
    const token = authHeader.split(' ')[1];
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch (error) {
    return res.status(401).json({ success: false, message: 'Invalid or expired token.' });
  }
};

module.exports = { authenticate };
