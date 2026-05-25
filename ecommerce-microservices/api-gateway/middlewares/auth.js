const jwt = require('jsonwebtoken');

// Validate required environment variables at startup
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  console.error('[Gateway] FATAL: JWT_SECRET environment variable is not set!');
  process.exit(1);
}

/**
 * JWT Authentication Middleware
 * Decodes the token and attaches user information to req.user
 * Forwards decodes metadata (id, role, email) to downstream microservices
 */
const authenticate = (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          message: 'Access denied. No authentication token provided.',
        },
      });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, JWT_SECRET);

    // Attach decoded user information to request object
    // Handles both standard 'id' and 'userId' schemas
    // IMPORTANT: Convert to string to handle MongoDB ObjectId serialization
    const userId = decoded.id || decoded.userId;
    const userIdString = userId ? String(userId).trim() : '';
    
    if (!userIdString) {
      console.error('[Gateway] ⚠ Decoded token missing id/userId field:', decoded);
      return res.status(401).json({
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          message: 'Invalid token: missing user ID.',
        },
      });
    }

    req.user = {
      id: userIdString,
      role: decoded.role || 'user',
      email: decoded.email || '',
    };
    
    console.log(`[Gateway] ✓ JWT verified. User: ${userIdString}, Role: ${req.user.role}`);

    next();
  } catch (error) {
    let errorCode = 'UNAUTHORIZED';
    let errorMessage = 'Invalid authentication token.';

    if (error.name === 'TokenExpiredError') {
      errorCode = 'TOKEN_EXPIRED';
      errorMessage = 'Your session has expired. Please log in again.';
    }

    console.error(`[Gateway] ✗ JWT verification failed:`, error.message);

    return res.status(401).json({
      success: false,
      error: {
        code: errorCode,
        message: errorMessage,
      },
    });
  }
};

/**
 * Role Authorization Middleware
 * Restricts route access to specific user roles
 * @param {Array<string>} allowedRoles 
 */
const authorize = (allowedRoles = []) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          message: 'Authentication required for this resource.',
        },
      });
    }

    if (allowedRoles.length > 0 && !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        error: {
          code: 'FORBIDDEN',
          message: 'You do not have permission to perform this action.',
        },
      });
    }

    next();
  };
};

const optionalAuthenticate = (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      const decoded = jwt.verify(token, JWT_SECRET);
      
      const userId = decoded.id || decoded.userId;
      const userIdString = userId ? String(userId).trim() : '';
      
      if (userIdString) {
        req.user = {
          id: userIdString,
          role: decoded.role || 'user',
          email: decoded.email || '',
        };
        console.log(`[Gateway] ✓ Optional auth verified. User: ${userIdString}`);
      }
    }
  } catch (error) {
    // Soft ignore token verification failures (e.g. expired tokens)
    console.warn('[Gateway] ⚠ Optional auth token verification failed:', error.message);
  }
  next();
};

module.exports = { authenticate, authorize, optionalAuthenticate };
