const { createProxyMiddleware } = require('http-proxy-middleware');
const services = require('../config/services');
const { authenticate, authorize, optionalAuthenticate } = require('../middlewares/auth');

/**
 * Creates a proxy middleware for a given service.
 * Injects authenticated user context (x-user-id, x-user-role, x-user-email)
 * into the headers forwarded to downstream microservices.
 */
const createProxy = (target, pathRewrite) => {
  return createProxyMiddleware({
    target,
    changeOrigin: true,
    pathRewrite,
    on: {
      error: (err, req, res) => {
        console.error(`[Gateway] Proxy error for ${target}: ${err.message}`);
        if (!res.headersSent) {
          res.status(503).json({
            success: false,
            error: {
              code: 'SERVICE_UNAVAILABLE',
              message: 'The requested downstream service is temporarily unavailable.',
            },
          });
        }
      },
      proxyReq: (proxyReq, req) => {
        // Forward request tracing ID
        if (req.id) {
          proxyReq.setHeader('x-request-id', req.id);
        }

        // Downstream Header Injection:
        // Inject authenticated user information extracted at the gateway level
        if (req.user) {
          // Only inject headers if values are not empty (prevents falsy checks from failing)
          const userId = String(req.user.id || '').trim();
          const userRole = String(req.user.role || '').trim();
          const userEmail = String(req.user.email || '').trim();
          
          if (userId) {
            proxyReq.setHeader('x-user-id', userId);
            console.log(`[Gateway][Proxy] ✓ Set x-user-id: ${userId}`);
          } else {
            console.warn(`[Gateway][Proxy] ⚠ req.user.id is empty or undefined. User object:`, req.user);
          }
          
          if (userRole) {
            proxyReq.setHeader('x-user-role', userRole);
          }
          
          if (userEmail) {
            proxyReq.setHeader('x-user-email', userEmail);
          }
          
          console.log(`[Gateway][Proxy] Context attached [User: ${userId}, Role: ${userRole}]`);
        } else {
          console.warn(`[Gateway][Proxy] ⚠ req.user is not set. Request is not authenticated.`);
        }
        
        // Forward original Authorization header as fallback
        const authHeader = req.headers.authorization;
        if (authHeader) {
          proxyReq.setHeader('authorization', authHeader);
          console.log(`[Gateway][Proxy] ✓ Forwarded Authorization header`);
        }
        
        console.log(`[Gateway][Proxy] Forwarding ${req.method} ${req.originalUrl} -> ${target}${req.url}`);
      },
    },
  });
};

const setupProxyRoutes = (app, authLimiter) => {
  // ==========================================
  // 0. AUTH SERVICE ROUTES (Dedicated perimeter auth routes)
  // ==========================================
  // Public auth routes with strict Gateway-level rate-limiting protection
  app.use('/api/auth/send-otp', authLimiter, createProxy(services.auth));
  app.use('/api/auth/resend-otp', authLimiter, createProxy(services.auth));
  app.use('/api/auth/verify-otp', authLimiter, createProxy(services.auth));
  app.use('/api/auth/register', authLimiter, createProxy(services.auth));
  app.use('/api/auth/login', authLimiter, createProxy(services.auth));
  app.use('/api/auth/2fa/verify-login', authLimiter, createProxy(services.auth));

  // Protected auth and session management routes
  app.use('/api/auth/2fa/setup', authenticate, createProxy(services.auth));
  app.use('/api/auth/2fa/enable', authenticate, createProxy(services.auth));
  app.use('/api/auth/2fa/disable', authenticate, createProxy(services.auth));
  app.use('/api/auth/activity', authenticate, createProxy(services.auth));

  // General auth fallback routing
  app.use('/api/auth', createProxy(services.auth));

  // ==========================================
  // 1. USER SERVICE ROUTES
  // ==========================================
  // Public user routes (Require stricter rate limiting)
  app.use('/api/users/login', authLimiter, createProxy(services.user));
  app.use('/api/users/register', authLimiter, createProxy(services.user));
  app.use('/api/users/2fa/login/sms/send', authLimiter, createProxy(services.user));
  app.use('/api/users/2fa/login/verify', authLimiter, createProxy(services.user));
  app.use('/api/users/phone/otp/send', authLimiter, createProxy(services.user));
  app.use('/api/users/phone/otp/verify', authLimiter, createProxy(services.user));

  // Protected user routes
  app.use('/api/users/profile', authenticate, createProxy(services.user));
  app.use('/api/users/2fa/setup', authenticate, authLimiter, createProxy(services.user));
  app.use('/api/users/2fa/enable', authenticate, authLimiter, createProxy(services.user));

  // Fallback for remaining user routes
  app.use('/api/users', createProxy(services.user));

  // ==========================================
  // 2. ADMIN & SELLER ROUTES
  // ==========================================
  // Allow both Admin and Seller to manage products
  app.use('/api/admin/products', authenticate, authorize(['admin', 'seller']), createProxy(services.product, {
    '^/api/admin/products': '/api/products'
  }));

  // Serve image uploads to admin/sellers
  app.use('/api/admin/uploads', authenticate, authorize(['admin', 'seller']), createProxy(services.product, {
    '^/api/admin/uploads': '/api/uploads'
  }));

  // Serve static uploads folder (e.g., product images) publicly
  app.use('/uploads', createProxy(services.product));

  // Admin & Seller order status updates
  app.use('/api/admin/orders/:id/status', authenticate, authorize(['admin', 'seller']), createProxy(services.order, {
    '^/api/admin/orders': '/api/orders'
  }));

  // Admin-only order listings and overall analytics
  app.use('/api/admin/orders', authenticate, authorize(['admin']), createProxy(services.order, {
    '^/api/admin/orders': '/api/orders/admin/all'
  }));
  app.use('/api/admin/analytics', authenticate, authorize(['admin']), createProxy(services.order, {
    '^/api/admin/analytics': '/api/orders/admin/analytics'
  }));

  // Seller-only order listings and seller analytics
  app.use('/api/seller/orders', authenticate, authorize(['seller']), createProxy(services.order, {
    '^/api/seller/orders': '/api/orders/seller/all'
  }));
  app.use('/api/seller/analytics', authenticate, authorize(['seller']), createProxy(services.order, {
    '^/api/seller/analytics': '/api/orders/seller/analytics'
  }));

  // Admin-only user management mappings
  app.use('/api/admin/users', authenticate, authorize(['admin']), createProxy(services.user, {
    '^/api/admin/users': '/api/users'
  }));

  // ==========================================
  // 3. PRODUCT SERVICE ROUTES (Publicly Viewable)
  // ==========================================
  app.use('/api/products', createProxy(services.product));

  // ==========================================
  // 4. CART SERVICE ROUTES (Require Authentication)
  // ==========================================
  app.use('/api/cart', authenticate, createProxy(services.cart));

  // ==========================================
  // 5. ORDER SERVICE ROUTES (Require Authentication)
  // ==========================================
  app.use('/api/orders', authenticate, createProxy(services.order));

  // ==========================================
  // 6. PAYMENT SERVICE ROUTES
  // ==========================================
  // Webhooks from Stripe/Razorpay must remain public so external processors can trigger updates
  app.use('/api/payments/webhook', createProxy(services.payment));
  // Creating a payment session requires user login
  app.use('/api/payments/create', authenticate, createProxy(services.payment));
  // Fallback payments routes
  app.use('/api/payments', authenticate, createProxy(services.payment));

  // ==========================================
  // 7. INVENTORY SERVICE ROUTES (Authenticated)
  // ==========================================
  app.use('/api/inventory', authenticate, createProxy(services.inventory));

  // ==========================================
  // 8. NOTIFICATION SERVICE ROUTES (Authenticated)
  // ==========================================
  // Notification preferences — get & update
  app.use('/api/notifications/preferences', authenticate, createProxy(services.notification));
  // Mark all read
  app.use('/api/notifications/read-all', authenticate, createProxy(services.notification));
  // Single notification — mark read or delete
  app.use('/api/notifications/:id', authenticate, createProxy(services.notification));
  // Main notifications list
  app.use('/api/notifications', authenticate, createProxy(services.notification));

  // ==========================================
  // 9. RECOMMENDATION SERVICE ROUTES
  // ==========================================
  app.use('/api/recommendations', optionalAuthenticate, createProxy(services.recommendation));
};

module.exports = setupProxyRoutes;
