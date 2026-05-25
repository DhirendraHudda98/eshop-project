/**
 * High-fidelity production logging middleware for API Gateway
 */
const requestLogger = (req, res, next) => {
  const start = Date.now();
  const { method, originalUrl, ip } = req;
  
  // Assign a lightweight, unique request tracing ID to each incoming API request without extra dependencies
  const requestId = req.headers['x-request-id'] || 
    `${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 7)}`;
  req.id = requestId;
  res.setHeader('x-request-id', requestId);

  const userAgent = req.headers['user-agent'] || 'Unknown Agent';

  res.on('finish', () => {
    const duration = Date.now() - start;
    const { statusCode } = res;
    
    // Choose severity level based on response code
    let level = 'INFO';
    if (statusCode >= 500) {
      level = 'ERROR';
    } else if (statusCode >= 400) {
      level = 'WARN';
    }

    const logMessage = `[Gateway][${level}][ReqId: ${requestId}] ${method} ${originalUrl} -> Status: ${statusCode} | Time: ${duration}ms | Client IP: ${ip} | User-Agent: ${userAgent}`;

    if (level === 'ERROR') {
      console.error(logMessage);
    } else if (level === 'WARN') {
      console.warn(logMessage);
    } else {
      console.log(logMessage);
    }
  });

  next();
};

module.exports = requestLogger;
