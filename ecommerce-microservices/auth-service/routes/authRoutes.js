const express = require('express');
const authController = require('../controllers/authController');
const {
  sendOtpValidator,
  verifyOtpValidator,
  passwordLoginValidator,
  enable2faValidator,
  registerValidator,
} = require('../middlewares/validator');
const otpRateLimitMiddleware  = require('../middlewares/otpRateLimit');
const suspiciousActivityMiddleware = require('../middlewares/suspiciousActivity');
const { authenticate } = require('../middlewares/authenticate');

const router = express.Router();

// ── 1. Passwordless OTP Authentication ────────────────────────────────────────
// Rate-limit → suspicious activity check → validate body → controller
router.post(
  '/send-otp',
  otpRateLimitMiddleware,
  suspiciousActivityMiddleware,
  sendOtpValidator,
  authController.sendOTP
);

router.post(
  '/resend-otp',
  otpRateLimitMiddleware,      // Enforce resend cooldown via rate limit
  sendOtpValidator,
  authController.resendOTP
);

router.post(
  '/verify-otp',
  verifyOtpValidator,
  authController.verifyOTP
);

// ── 2. Standard Login / Registration ─────────────────────────────────────────
router.post('/register', registerValidator, authController.register);
router.post('/login',    passwordLoginValidator, authController.login);
router.post('/firebase-login', authController.firebaseLogin);
router.post('/logout',   authController.logout);
router.post('/refresh',  authController.refresh);

// ── 3. Two-Factor Authentication (TOTP) ──────────────────────────────────────
router.post('/2fa/setup',        authenticate, authController.setup2FA);
router.post('/2fa/enable',       authenticate, enable2faValidator, authController.enable2FA);
router.post('/2fa/disable',      authenticate, authController.disable2FA);
router.post('/2fa/verify-login', authController.verify2FALogin);

// ── 4. Security & Audit Logs ──────────────────────────────────────────────────
router.get('/activity',  authenticate, authController.getLoginActivity);
router.get('/otp-audit', authenticate, authController.getOTPAuditLog); // Admin only

module.exports = router;
