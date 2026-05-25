const morgan = require('morgan');

// Register a custom morgan token for Request Tracing Correlation ID
morgan.token('req-id', (req) => req.id || 'N/A');

/**
 * Distributed tracing middleware
 * Extracts the correlation ID passed from the perimeter API Gateway
 */
const tracingMiddleware = (req, res, next) => {
  // Capture request-id or correlation-id headers
  const requestId = req.headers['x-request-id'] || 
                    req.headers['x-correlation-id'] || 
                    `INT-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`;
  
  req.id = requestId;
  res.setHeader('x-request-id', requestId);
  next();
};

/**
 * Returns a configured custom morgan logging middleware incorporating the Request ID
 */
const requestLogger = () => {
  return morgan('[ProductService][ReqId: :req-id] :method :url :status | Time: :response-time ms | Size: :res[content-length] bytes');
};

module.exports = {
  tracingMiddleware,
  requestLogger
};
