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
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch (error) {
    return res.status(401).json({ success: false, message: 'Invalid or expired token.' });
  }
};

module.exports = { authenticate };
