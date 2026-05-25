require('dotenv').config();
const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const connectDB = require('./config/db');
const notificationRoutes = require('./routes/notificationRoutes');
const errorHandler = require('./middlewares/errorHandler');
const { startRetryScheduler } = require('./config/retryQueue');

const app = express();
const PORT = process.env.PORT || 3006;

// ── Database Connection ────────────────────────────────────────────────────────
connectDB();

// ── Middlewares ────────────────────────────────────────────────────────────────
app.use(cors());
app.use(morgan('dev'));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ── Health Check ───────────────────────────────────────────────────────────────
app.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Notification Service is running',
    service: 'notification-service',
    version: '2.0.0',
    channels: {
      email: process.env.SMTP_USER && !process.env.SMTP_USER.includes('your_email') ? 'configured' : 'simulation',
      sms: process.env.TWILIO_ACCOUNT_SID && !process.env.TWILIO_ACCOUNT_SID.includes('your_twilio') ? 'configured' : 'simulation',
      push: process.env.FCM_PROJECT_ID && !process.env.FCM_PROJECT_ID.includes('your_firebase') ? 'configured' : 'simulation',
    },
    timestamp: new Date().toISOString(),
  });
});

// ── Routes ─────────────────────────────────────────────────────────────────────
// Internal event route and user-facing notification routes
app.use('/api', notificationRoutes);          // /api/internal/event
app.use('/api/notifications', notificationRoutes); // /api/notifications/*

// ── 404 Handler ────────────────────────────────────────────────────────────────
app.use('*', (req, res) => {
  res.status(404).json({ success: false, message: `Route ${req.originalUrl} not found` });
});

// ── Error Handler ──────────────────────────────────────────────────────────────
app.use(errorHandler);

// ── Start Server ───────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n[NotificationService] 🔔 Running on port ${PORT} in ${process.env.NODE_ENV || 'development'} mode`);
  console.log(`[NotificationService] Channels: Email(${process.env.SMTP_USER ? 'SMTP' : 'SIM'}) | SMS(${process.env.TWILIO_ACCOUNT_SID ? 'Twilio' : 'SIM'}) | Push(${process.env.FCM_PROJECT_ID ? 'FCM' : 'SIM'})\n`);
  
  // Start retry queue scheduler
  startRetryScheduler();
});

module.exports = app;
