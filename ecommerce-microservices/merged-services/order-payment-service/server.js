require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const mongoose = require('mongoose');

// Import routes directly from constituent services
const orderRoutes = require('../../order-service/routes/orderRoutes');
const paymentRoutes = require('../../payment-service/routes/paymentRoutes');

const errorHandler = require('../../order-service/middlewares/errorHandler');

const app = express();
const PORT = process.env.PORT || 3004;

// Connect to MongoDB Atlas with optimized pooling
mongoose.connect(process.env.MONGO_URI, {
  maxPoolSize: 10,
})
.then(() => console.log('[OrderPaymentService] Connected to MongoDB Atlas successfully'))
.catch(err => console.error('[OrderPaymentService] MongoDB connection error:', err));

app.use(helmet());
app.use(cors());
app.use(morgan('dev'));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Health check endpoint for AWS ALB / Docker probes
app.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Order Payment Service is healthy and functional',
    service: 'order-payment-service',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/orders', orderRoutes);
app.use('/api/payments', paymentRoutes);

// Unmatched route 404 handler
app.use('*', (req, res) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.originalUrl} not found in Order Payment Service.`
  });
});

app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`[OrderPaymentService] Running on port ${PORT} in production mode`);
});
