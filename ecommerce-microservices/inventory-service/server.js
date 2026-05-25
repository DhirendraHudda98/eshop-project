require('dotenv').config();
const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const { initDB } = require('./config/db');
const inventoryRoutes = require('./routes/inventoryRoutes');
const errorHandler = require('./middlewares/errorHandler');

const app = express();
const PORT = process.env.PORT || 3007;

// Initialize Database Schema if not exists
initDB();

// Global Middlewares
app.use(cors());
app.use(morgan('dev'));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Health Check API
app.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Inventory Service is healthy and running',
    service: 'inventory-service',
    timestamp: new Date().toISOString(),
  });
});

// Mount Routes
app.use('/api/inventory', inventoryRoutes);

// 404 handler for unmatched routes
app.use('*', (req, res) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.originalUrl} not found in Inventory Service`,
  });
});

// Global error handler (must be registered last)
app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`[InventoryService] Running on port ${PORT} in ${process.env.NODE_ENV || 'development'} mode`);
});

module.exports = app;
