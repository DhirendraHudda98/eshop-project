/**
 * EShop perimeter Web Application Firewall (WAF) middleware
 * Scans inbound requests for common exploitation patterns (SQL Injection, XSS, Path Traversal)
 */
const { AppError } = require('./errorHandler');

// Security threat signature definitions
const SIGNATURES = {
  SQL_INJECTION: {
    pattern: /union\s+select|select\s+.*\s+from|or\s+\d+\s*=\s*\d+|['"]\s*or\s*['"]\d+['"]\s*=\s*['"]\d+/i,
    description: 'SQL Injection attempt detected'
  },
  XSS: {
    pattern: /<script|javascript:|onerror\s*=|=["']javascript:|onload\s*=/i,
    description: 'Cross-Site Scripting (XSS) payload detected'
  },
  PATH_TRAVERSAL: {
    pattern: /\.\.\/|\.\.\\|etc\/passwd|boot\.ini/i,
    description: 'Directory path traversal attempt detected'
  }
};

/**
 * Recursively scans a given value for threat signatures
 * @param {any} value Value to inspect (string, object, array, etc.)
 * @returns {object|null} Match details or null if safe
 */
const scanValue = (value) => {
  if (!value) return null;

  if (typeof value === 'string') {
    for (const [threatType, details] of Object.entries(SIGNATURES)) {
      if (details.pattern.test(value)) {
        return { threatType, description: details.description, payload: value };
      }
    }
  } else if (Array.isArray(value)) {
    for (const item of value) {
      const match = scanValue(item);
      if (match) return match;
    }
  } else if (typeof value === 'object') {
    for (const [key, val] of Object.entries(value)) {
      // Scan keys as well to prevent key-based injection attacks
      const keyMatch = scanValue(key);
      if (keyMatch) return keyMatch;

      const valMatch = scanValue(val);
      if (valMatch) return valMatch;
    }
  }

  return null;
};

const wafMiddleware = (req, res, next) => {
  console.log(`[WAF] Intercepting request: ${req.method} ${req.originalUrl}`);
  const start = Date.now();
  const requestId = req.id || 'N/A';
  const { query, params, body, path, method, ip } = req;

  // 1. Scan query parameters
  if (query) {
    const queryMatch = scanValue(query);
    if (queryMatch) {
      return blockRequest(req, res, queryMatch, 'QUERY_PARAMS');
    }
  }

  // 2. Scan URL path parameters
  if (params) {
    const paramsMatch = scanValue(params);
    if (paramsMatch) {
      return blockRequest(req, res, paramsMatch, 'PATH_PARAMS');
    }
  }

  // 3. Scan request body (WAF scans bodies if pre-parsed, otherwise downstream catches it)
  if (body && Object.keys(body).length > 0) {
    const bodyMatch = scanValue(body);
    if (bodyMatch) {
      return blockRequest(req, res, bodyMatch, 'REQUEST_BODY');
    }
  }

  next();
};

/**
 * Standard security block logging & error response emitter
 */
const blockRequest = (req, res, match, source) => {
  const eventId = `SEC-ERR-${Date.now().toString(36).toUpperCase()}`;
  const logMessage = `[Gateway][SECURITY][BLOCK][EventId: ${eventId}][ReqId: ${req.id}] Threat: ${match.threatType} | Description: ${match.description} | Source: ${source} | Payload: "${match.payload}" | IP: ${req.ip} | Path: ${req.method} ${req.originalUrl}`;
  
  console.error(logMessage);

  res.status(403).json({
    success: false,
    error: {
      code: 'FORBIDDEN_SECURITY_VIOLATION',
      message: 'Access denied. The Web Application Firewall (WAF) blocked this request due to detected security threat signatures.',
      eventId: eventId,
      incidentDetails: process.env.NODE_ENV === 'development' ? {
        threatType: match.threatType,
        detectedIn: source,
        signatureMatch: match.description
      } : undefined,
      timestamp: new Date().toISOString()
    }
  });
};

module.exports = wafMiddleware;
