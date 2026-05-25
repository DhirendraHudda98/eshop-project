require('dotenv').config();
const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const { initDB } = require('./config/db');
const paymentRoutes = require('./routes/paymentRoutes');
const errorHandler = require('./middlewares/errorHandler');

const app = express();
const PORT = process.env.PORT || 3005;

// Initialize MySQL database schema if not exists
initDB();

// Global Middlewares
app.use(cors());
app.use(morgan('dev'));

// Configure JSON body parser with raw body retention for Stripe webhooks
app.use(express.json({
  verify: (req, res, buf) => {
    if (req.originalUrl.includes('/webhook')) {
      req.rawBody = buf; // retain exact, unmodified raw bytes for signature checks
    }
  }
}));
app.use(express.urlencoded({ extended: true }));

// Health Check API
app.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Payment Service is healthy and running',
    service: 'payment-service',
    timestamp: new Date().toISOString(),
  });
});

// Mount Routes
app.use('/api/payments', paymentRoutes);

// 404 handler for unmatched routes
app.use('*', (req, res) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.originalUrl} not found in Payment Service`,
  });
});

// Global error handler
app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`[PaymentService] Running on port ${PORT} in ${process.env.NODE_ENV || 'development'} mode`);
});

module.exports = app;
