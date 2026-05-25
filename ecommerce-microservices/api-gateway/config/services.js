// Service registry - update URLs for Docker/production deployments
const isProduction = process.env.NODE_ENV === 'production';

const services = {
  auth: process.env.AUTH_SERVICE_URL || (isProduction ? 'http://auth-user-service:3001' : 'http://localhost:3008'),
  user: process.env.USER_SERVICE_URL || (isProduction ? 'http://auth-user-service:3001' : 'http://localhost:3001'),
  product: process.env.PRODUCT_SERVICE_URL || (isProduction ? 'http://product-cart-service:3002' : 'http://localhost:3002'),
  cart: process.env.CART_SERVICE_URL || (isProduction ? 'http://product-cart-service:3002' : 'http://localhost:3003'),
  order: process.env.ORDER_SERVICE_URL || (isProduction ? 'http://order-payment-service:3004' : 'http://localhost:3004'),
  payment: process.env.PAYMENT_SERVICE_URL || (isProduction ? 'http://order-payment-service:3004' : 'http://localhost:3005'),
  notification: process.env.NOTIFICATION_SERVICE_URL || (isProduction ? 'http://notification-service:3006' : 'http://localhost:3006'),
  inventory: process.env.INVENTORY_SERVICE_URL || (isProduction ? 'http://product-cart-service:3002' : 'http://localhost:3002'),
  recommendation: process.env.RECOMMENDATION_SERVICE_URL || (isProduction ? 'http://product-cart-service:3002' : 'http://localhost:3009'),
};

module.exports = services;
