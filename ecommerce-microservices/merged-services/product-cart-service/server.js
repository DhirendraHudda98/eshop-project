require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const mongoose = require('mongoose');
const path = require('path');

// Import routes directly from constituent services
const productRoutes = require('../../product-service/routes/productRoutes');
const uploadRoutes = require('../../product-service/routes/uploadRoutes');
const cartRoutes = require('../../cart-service/routes/cartRoutes');
const inventoryRoutes = require('../../inventory-service/routes/inventoryRoutes');
const recommendationRoutes = require('../../recommendation-service/routes/recommendationRoutes');

const errorHandler = require('../../product-service/middlewares/errorHandler');

const app = express();
const PORT = process.env.PORT || 3002;

// Connect to MongoDB Atlas with optimized pooling
mongoose.connect(process.env.MONGO_URI, {
  maxPoolSize: 10,
})
.then(() => console.log('[ProductCartService] Connected to MongoDB Atlas successfully'))
.catch(err => console.error('[ProductCartService] MongoDB connection error:', err));

app.use(helmet());
app.use(cors());
app.use(morgan('dev'));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Health check endpoint for AWS ALB / Docker probes
app.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Product Cart Service is healthy and functional',
    service: 'product-cart-service',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/products', productRoutes);
app.use('/api/uploads', uploadRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api/recommendations', recommendationRoutes);

// Static uploads folder for serving product images directly from product-service directory
app.use('/uploads', express.static(path.join(__dirname, '../../product-service/uploads')));

// Unmatched route 404 handler
app.use('*', (req, res) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.originalUrl} not found in Product Cart Service.`
  });
});

app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`[ProductCartService] Running on port ${PORT} in production mode`);
});
