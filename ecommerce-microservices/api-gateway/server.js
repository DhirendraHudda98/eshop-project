require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { generalLimiter, authLimiter } = require('./middlewares/rateLimiter');
const requestLogger = require('./middlewares/logger');
const wafMiddleware = require('./middlewares/waf');
const { errorHandler, AppError } = require('./middlewares/errorHandler');
const setupProxyRoutes = require('./routes/proxyRoutes');
const services = require('./config/services');

const app = express();
const PORT = process.env.PORT || 3000;

// 1. Security Headers (Helmet)
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));

// 2. High-performance CORS policy matching our frontend configuration
app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (like mobile apps, curl, or postman)
      if (!origin) return callback(null, true);
      
      // Dynamically allow any local development origins (localhost, 127.0.0.1)
      const isLocalhost = origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:');
      
      const allowedOrigins = process.env.FRONTEND_URL 
        ? process.env.FRONTEND_URL.split(',').map(o => o.trim()) 
        : ['http://localhost:5173'];

      if (isLocalhost || allowedOrigins.includes(origin) || allowedOrigins.includes('*')) {
        callback(null, true);
      } else {
        callback(new Error('CORS blocked this request.'));
      }
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
  })
);

// 3. Structured tracing logger
app.use(requestLogger);

// 4. Rate Limiting protection at perimeter
app.use(generalLimiter);

// 4.5. Web Application Firewall (WAF) threat filtering
app.use(wafMiddleware);



// 5. Gateway Health Check (incorporates down-stream microservice availability check)
app.get('/health', async (req, res, next) => {
  const axios = require('axios');
  try {
    const serviceChecks = await Promise.allSettled(
      Object.entries(services).map(async ([name, url]) => {
        await axios.get(`${url}/health`, { timeout: 2000 });
        return { name, status: 'up', url };
      })
    );

    const results = serviceChecks.reduce((acc, result, index) => {
      const name = Object.keys(services)[index];
      acc[name] = result.status === 'fulfilled' ? 'up' : 'down';
      return acc;
    }, {});

    const allUp = Object.values(results).every((s) => s === 'up');

    res.status(allUp ? 200 : 207).json({
      success: allUp,
      message: 'API Gateway health check',
      gateway: 'up',
      services: results,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    next(new AppError('Failed to run health checks', 500, 'HEALTH_CHECK_FAILED'));
  }
});

// 6. Basic Gateway Documentation
app.get('/api', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'EShop API Gateway',
    version: '1.0.0',
    endpoints: {
      users: '/api/users',
      products: '/api/products',
      cart: '/api/cart',
      orders: '/api/orders',
      payments: '/api/payments',
      notifications: '/api/notifications',
      inventory: '/api/inventory',
    },
    docs: 'See README.md for full API documentation',
  });
});

// 7. Initialize secure microservice proxy routing
setupProxyRoutes(app, authLimiter);

// Parse JSON bodies (ONLY for gateway-native routes, proxy handles its own parsing)
app.use(express.json());

// 8. 404 fallback for unmatched routes
app.use('*', (req, res, next) => {
  next(new AppError(`Route ${req.originalUrl} not found. Visit /api for available endpoints.`, 404, 'ROUTE_NOT_FOUND'));
});

// 9. Centralized Error Handler (MUST be the final middleware)
app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`[Gateway] Running on port ${PORT} in ${process.env.NODE_ENV || 'development'} mode`);
  console.log('[Gateway] Routing to services:');
  Object.entries(services).forEach(([name, url]) => {
    console.log(`  /api/${name}s → ${url}`);
  });
});

module.exports = app;
