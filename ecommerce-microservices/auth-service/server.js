require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const connectDB = require('./config/db');
const authRoutes = require('./routes/authRoutes');
const errorHandler = require('./middlewares/errorHandler');

const app = express();
const PORT = process.env.PORT || 3008;

// Connect to MongoDB database
connectDB();

// 1. Production Security Headers
app.use(helmet());

// 2. High-performance cross-origin parameters
app.use(cors({
  origin: '*', // Dynamic CORS handled at API Gateway level
  credentials: true
}));

// 3. Logger and Parser Middlewares
app.use(morgan('dev'));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Register a custom lightweight cookie parser middleware to avoid dependency installation
app.use((req, res, next) => {
  req.cookies = {};
  const cookieHeader = req.headers.cookie;
  if (cookieHeader) {
    cookieHeader.split(';').forEach(cookie => {
      const parts = cookie.split('=');
      if (parts[0]) {
        req.cookies[parts[0].trim()] = (parts[1] || '').trim();
      }
    });
  }
  next();
});

// 4. Gateway Downstream Service Health Check
app.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Auth Service is healthy and functional',
    service: 'auth-service',
    timestamp: new Date().toISOString(),
  });
});

// 5. Connect Auth routing
app.use('/api/auth', authRoutes);

// 6. Fallback unmatched routes 404 handler
app.use('*', (req, res) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.originalUrl} not found in Auth Service.`,
  });
});

// 7. Global Error Handler Middleware
app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`[AuthService] Running on port ${PORT} in ${process.env.NODE_ENV || 'development'} mode`);
});

module.exports = app;
