const jwt = require('jsonwebtoken');

const authenticate = (req, res, next) => {
  try {
    // First, check for API Gateway authentication headers (preferred in production)
    const gatewayUserId = req.headers['x-user-id'];
    if (gatewayUserId) {
      req.user = {
        id: gatewayUserId,
        userId: gatewayUserId,
        role: req.headers['x-user-role'] || 'user',
        email: req.headers['x-user-email'] || '',
      };
      return next();
    }

    // Fallback: Direct JWT token (for direct service-to-service calls)
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ success: false, message: 'Access denied. No token provided.' });
    }
    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;
    next();
  } catch (error) {
    return res.status(401).json({ success: false, message: 'Invalid or expired token.' });
  }
};

const authorizeAdmin = (req, res, next) => {
  if (req.user && req.user.role === 'admin') return next();
  return res.status(403).json({ success: false, message: 'Admin privileges required.' });
};

const authorizeSellerOrAdmin = (req, res, next) => {
  if (req.user && (req.user.role === 'admin' || req.user.role === 'seller')) return next();
  return res.status(403).json({ success: false, message: 'Seller or Admin privileges required.' });
};

module.exports = { authenticate, authorizeAdmin, authorizeSellerOrAdmin };
