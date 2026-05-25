require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const mongoose = require('mongoose');

// Import routers directly from original services (hoisted CommonJS resolution)
const authRoutes = require('../../auth-service/routes/authRoutes');
const userRoutes = require('../../user-service/routes/userRoutes');
const errorHandler = require('../../auth-service/middlewares/errorHandler');

const app = express();
const PORT = process.env.PORT || 3001;

// MongoDB Connection with optimized pooling
mongoose.connect(process.env.MONGO_URI, {
  maxPoolSize: 10,
})
.then(() => console.log('[AuthUserService] Connected to MongoDB Atlas successfully'))
.catch(err => console.error('[AuthUserService] MongoDB connection error:', err));

app.use(helmet());
app.use(cors());
app.use(morgan('dev'));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Custom lightweight cookie parser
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

// Health check endpoint for AWS ALB / Docker probes
app.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Auth User Service is healthy and functional',
    service: 'auth-user-service',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);

// Unmatched route 404 handler
app.use('*', (req, res) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.originalUrl} not found in Auth User Service.`
  });
});

app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`[AuthUserService] Running on port ${PORT} in production mode`);
});
