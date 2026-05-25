require('dotenv').config();
const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const connectDB = require('./config/db');
const path = require('path');
const productRoutes = require('./routes/productRoutes');
const uploadRoutes = require('./routes/uploadRoutes');
const errorHandler = require('./middlewares/errorHandler');
const { tracingMiddleware, requestLogger } = require('./middlewares/tracing');

const app = express();
const PORT = process.env.PORT || 3002;

connectDB();

app.use(cors());
app.use(tracingMiddleware);
app.use(requestLogger());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Health check for AWS load balancer
app.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Product Service is running',
    service: 'product-service',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/products', productRoutes);
app.use('/api/uploads', uploadRoutes);
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

app.use('*', (req, res) => {
  res.status(404).json({ success: false, message: `Route ${req.originalUrl} not found` });
});

app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`[ProductService] Running on port ${PORT} in ${process.env.NODE_ENV || 'development'} mode`);
});

module.exports = app;
