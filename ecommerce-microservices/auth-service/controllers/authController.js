const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { generateSecret, generateURI, verifySync } = require('otplib');
const QRCode = require('qrcode');
const User = require('../models/User');
const Session = require('../models/Session');
const OTPAuditLog = require('../models/OTPAuditLog');
const otpService = require('../services/otpService');
const admin = require('../config/firebaseAdmin');

// ── JWT Helpers ───────────────────────────────────────────────────────────────

// Validate required environment variables at startup
const JWT_SECRET = process.env.JWT_SECRET;
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET;

if (!JWT_SECRET) {
  console.error('[AuthController] FATAL: JWT_SECRET environment variable is not set!');
  process.exit(1);
}
if (!JWT_REFRESH_SECRET) {
  console.error('[AuthController] FATAL: JWT_REFRESH_SECRET environment variable is not set!');
  process.exit(1);
}

const generateAccessToken = (user) =>
  jwt.sign(
    { id: user._id, role: user.role, name: user.name, phone_number: user.phone_number, email: user.email },
    JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '15m' }
  );

const generateRefreshToken = (user) =>
  jwt.sign(
    { id: user._id },
    JWT_REFRESH_SECRET,
    { expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d' }
  );

// ── Device Helpers ────────────────────────────────────────────────────────────

const getDeviceString = (userAgent) => {
  if (!userAgent) return 'Unknown Device';
  if (/Mobile|Android|iPhone/i.test(userAgent)) return 'Mobile Phone';
  if (/Windows/i.test(userAgent)) return 'Windows PC';
  if (/Macintosh/i.test(userAgent)) return 'macOS Laptop';
  if (/Linux/i.test(userAgent)) return 'Linux Desktop';
  return 'Web Browser';
};

const getClientIp = (req) =>
  req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
  req.headers['x-real-ip'] ||
  req.socket?.remoteAddress ||
  req.ip ||
  '127.0.0.1';

// ── Session Issuer ────────────────────────────────────────────────────────────

const createSession = async (user, req) => {
  const accessToken  = generateAccessToken(user);
  const refreshToken = generateRefreshToken(user);
  const ip           = getClientIp(req);

  await Session.create({
    userId:     user._id,
    refreshToken,
    deviceInfo: getDeviceString(req.headers['user-agent']),
    ipAddress:  ip,
    location:   'India',
    expiresAt:  new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
  });

  return { accessToken, refreshToken };
};

const setRefreshCookie = (res, refreshToken) => {
  res.cookie('refreshToken', refreshToken, {
    httpOnly: true,
    secure:   process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge:   7 * 24 * 60 * 60 * 1000,
  });
};

const publicUser = (user, extra = {}) => ({
  id:                user._id,
  name:              user.name,
  email:             user.email,
  phone_number:      user.phone_number,
  phone:             user.phone,
  role:              user.role,
  two_factor_enabled: user.two_factor_enabled,
  gender:            user.gender || 'male',
  dob:               user.dob || '',
  altPhone:          user.altPhone || '',
  addresses:         user.addresses || [],
  ...extra,
});

// ── OTP Controllers ───────────────────────────────────────────────────────────

/**
 * POST /auth/send-otp
 * Body: { phoneNumber?, email?, type: 'login'|'signup'|'password_reset' }
 */
exports.sendOTP = async (req, res, next) => {
  try {
    const ip = req.clientIp || getClientIp(req);
    const { phoneNumber, email, type = 'login' } = req.body;
    const identifier = phoneNumber || email;

    if (!identifier) {
      return res.status(400).json({ success: false, message: 'Phone number or email is required.' });
    }

    const VALID_TYPES = ['login', 'signup', 'password_reset'];
    if (!VALID_TYPES.includes(type)) {
      return res.status(400).json({ success: false, message: `Invalid OTP type. Must be one of: ${VALID_TYPES.join(', ')}` });
    }

    // Check account lock (only for existing users)
    const userQuery = email ? { email: email.toLowerCase() } : { phone_number: phoneNumber };
    const existingUser = await User.findOne(userQuery);
    if (existingUser?.lockUntil && existingUser.lockUntil > new Date()) {
      const minutesLeft = Math.ceil((existingUser.lockUntil - new Date()) / 60000);
      return res.status(403).json({
        success: false,
        code:    'ACCOUNT_LOCKED',
        message: `Account is locked. Please try again in ${minutesLeft} minutes.`,
        retryAfterMinutes: minutesLeft,
      });
    }

    // Suspicious activity flag — attach warning to response but don't block
    const suspiciousWarning = req.suspiciousActivity
      ? 'Unusual activity detected on this account. Proceed with caution.'
      : undefined;

    const result = await otpService.generateOTP({
      identifier,
      type,
      ip,
      userAgent: req.headers['user-agent'],
    });

    if (!result.success) {
      return res.status(429).json({
        success: false,
        code:    result.code,
        message: result.message,
        retryAfterSeconds: result.retryAfterSeconds,
      });
    }

    return res.status(200).json({
      success:          true,
      message:          `OTP sent to ${result.maskedIdentifier}`,
      maskedIdentifier: result.maskedIdentifier,
      channel:          result.channel,
      expiresInSeconds: result.expiresInSeconds,
      cooldownSeconds:  result.cooldownSeconds,
      isTrustedDevice:  false,
      warning:          suspiciousWarning,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /auth/resend-otp
 * Delegates to sendOTP — cooldown is enforced inside otpService.generateOTP.
 */
exports.resendOTP = async (req, res, next) => {
  try {
    const ip = req.clientIp || getClientIp(req);
    const { phoneNumber, email, type = 'login' } = req.body;
    const identifier = phoneNumber || email;

    if (!identifier) {
      return res.status(400).json({ success: false, message: 'Phone number or email is required.' });
    }

    // Log resend event
    OTPAuditLog.create({
      identifier,
      type,
      event:     'resend_requested',
      ipAddress: ip,
      userAgent: req.headers['user-agent'],
    }).catch(() => {});

    const result = await otpService.generateOTP({
      identifier,
      type,
      ip,
      userAgent: req.headers['user-agent'],
    });

    if (!result.success) {
      return res.status(429).json({
        success: false,
        code:    result.code,
        message: result.message,
        retryAfterSeconds: result.retryAfterSeconds,
      });
    }

    return res.status(200).json({
      success:          true,
      message:          `New OTP sent to ${result.maskedIdentifier}`,
      maskedIdentifier: result.maskedIdentifier,
      channel:          result.channel,
      expiresInSeconds: result.expiresInSeconds,
      cooldownSeconds:  result.cooldownSeconds,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /auth/verify-otp
 * Body: { phoneNumber?, email?, otp, type, rememberDevice? }
 */
exports.verifyOTP = async (req, res, next) => {
  try {
    const ip = req.clientIp || getClientIp(req);
    const { phoneNumber, email, otp, type = 'login', rememberDevice = false } = req.body;
    const identifier = phoneNumber || email;

    if (!identifier || !otp) {
      return res.status(400).json({ success: false, message: 'Identifier and OTP code are required.' });
    }

    const result = await otpService.verifyOTP({
      identifier,
      type,
      code:           otp,
      rememberDevice: !!rememberDevice,
      ip,
      userAgent:      req.headers['user-agent'],
      req,
    });

    if (!result.success) {
      const statusCode = result.code === 'ACCOUNT_LOCKED' ? 403 : 400;
      return res.status(statusCode).json({
        success:      false,
        code:         result.code,
        message:      result.message,
        attemptsLeft: result.attemptsLeft ?? undefined,
      });
    }

    const { user, isNewUser, isTrustedDevice, trustedToken } = result;

    // Check if TOTP 2FA is enabled for this user
    if (user.two_factor_enabled) {
      const preAuthToken = jwt.sign(
        { userId: user._id, isPreAuth: true },
        JWT_SECRET,
        { expiresIn: '5m' }
      );
      return res.status(200).json({
        success:      true,
        requires2FA:  true,
        preAuthToken,
        message:      'Two-Factor Authentication is enabled. Please provide your TOTP code.',
      });
    }

    // Issue JWT session
    const { accessToken, refreshToken } = await createSession(user, req);
    setRefreshCookie(res, refreshToken);

    return res.status(isNewUser ? 201 : 200).json({
      success:        true,
      message:        isNewUser ? 'Account created and logged in successfully!' : 'Login successful!',
      accessToken,
      refreshToken,
      isTrustedDevice,
      trustedToken,
      user:           publicUser(user, { isNewUser }),
    });
  } catch (error) {
    next(error);
  }
};

// ── Standard Email/Password Login ─────────────────────────────────────────────

exports.login = async (req, res, next) => {
  try {
    const { email, phoneNumber, password } = req.body;

    let query = {};
    if (email)       query.email        = email.toLowerCase();
    else if (phoneNumber) query.phone_number = phoneNumber;
    else return res.status(400).json({ success: false, message: 'Please provide email or phone number' });

    const user = await User.findOne(query).select('+password');
    if (!user || !user.isActive) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    if (user.lockUntil && user.lockUntil > new Date()) {
      const minutesLeft = Math.ceil((user.lockUntil - new Date()) / 60000);
      return res.status(403).json({ success: false, code: 'ACCOUNT_LOCKED', message: `Account locked. Try again after ${minutesLeft} minutes.` });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      user.failedLoginAttempts += 1;
      if (user.failedLoginAttempts >= 5) {
        user.lockUntil = new Date(Date.now() + 15 * 60 * 1000);
        user.failedLoginAttempts = 0;
      }
      await user.save();
      return res.status(401).json({
        success: false,
        message: user.lockUntil
          ? 'Too many failed attempts. Account locked for 15 minutes.'
          : 'Invalid credentials',
      });
    }

    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    await user.save();

    if (user.two_factor_enabled) {
      const preAuthToken = jwt.sign(
        { userId: user._id, isPreAuth: true },
        JWT_SECRET,
        { expiresIn: '5m' }
      );
      return res.status(200).json({ success: true, requires2FA: true, preAuthToken, message: 'Two-factor auth required.' });
    }

    const { accessToken, refreshToken } = await createSession(user, req);
    setRefreshCookie(res, refreshToken);

    return res.status(200).json({ success: true, message: 'Login successful', accessToken, refreshToken, user: publicUser(user) });
  } catch (error) {
    next(error);
  }
};

// ── Token Refresh ─────────────────────────────────────────────────────────────

exports.refresh = async (req, res, next) => {
  try {
    const refreshToken = req.cookies?.refreshToken || req.body.refreshToken;
    if (!refreshToken) return res.status(401).json({ success: false, message: 'No refresh token provided.' });

    let decoded;
    try {
      decoded = jwt.verify(refreshToken, JWT_REFRESH_SECRET);
    } catch {
      return res.status(401).json({ success: false, message: 'Invalid or expired refresh token. Please log in again.' });
    }

    const session = await Session.findOne({ refreshToken });
    if (!session) {
      console.warn(`[Security] Refresh token reuse detected — revoking all sessions for ${decoded.id}`);
      await Session.deleteMany({ userId: decoded.id });
      return res.status(401).json({ success: false, message: 'Security alert: session revoked. Please log in again.' });
    }

    const user = await User.findById(decoded.id);
    if (!user || !user.isActive) return res.status(401).json({ success: false, message: 'User account is inactive' });

    const newAccessToken  = generateAccessToken(user);
    const newRefreshToken = generateRefreshToken(user);

    session.refreshToken = newRefreshToken;
    session.expiresAt    = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await session.save();

    setRefreshCookie(res, newRefreshToken);
    return res.status(200).json({ success: true, accessToken: newAccessToken, refreshToken: newRefreshToken });
  } catch (error) {
    next(error);
  }
};

// ── Logout ────────────────────────────────────────────────────────────────────

exports.logout = async (req, res, next) => {
  try {
    const refreshToken = req.cookies?.refreshToken || req.body.refreshToken;
    if (refreshToken) await Session.deleteOne({ refreshToken });
    res.clearCookie('refreshToken');
    return res.status(200).json({ success: true, message: 'Logged out successfully.' });
  } catch (error) {
    next(error);
  }
};

// ── Registration ──────────────────────────────────────────────────────────────

exports.register = async (req, res, next) => {
  try {
    const { name, email, password, phoneNumber } = req.body;

    const existingEmail = await User.findOne({ email: email.toLowerCase() });
    if (existingEmail) return res.status(400).json({ success: false, message: 'A user with this email already exists.' });

    if (phoneNumber) {
      const existingPhone = await User.findOne({ phone_number: phoneNumber });
      if (existingPhone) return res.status(400).json({ success: false, message: 'A user with this phone number already exists.' });
    }

    const user = await User.create({ name, email: email.toLowerCase(), password, phone_number: phoneNumber || undefined });
    const { accessToken, refreshToken } = await createSession(user, req);
    setRefreshCookie(res, refreshToken);

    return res.status(201).json({
      success: true,
      message: 'User registered successfully',
      accessToken,
      refreshToken,
      user:    publicUser(user),
    });
  } catch (error) {
    next(error);
  }
};

// ── 2FA TOTP ──────────────────────────────────────────────────────────────────

exports.setup2FA = async (req, res, next) => {
  try {
    // User is already authenticated by the authenticate middleware
    if (!req.user || !req.user.id) {
      console.error('[AuthController] setup2FA called without authenticated user.');
      return res.status(401).json({ success: false, message: 'Unauthorized. Please log in.' });
    }

    const userId = req.user.id;
    console.log(`[AuthController] Setting up 2FA for user: ${userId}`);

    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const secret     = generateSecret();
    const emailLabel = user.email || user.phone_number || 'user';
    const otpAuthUrl = generateURI({ secret, label: emailLabel, issuer: 'EShop' });
    const qrCodeUrl  = await QRCode.toDataURL(otpAuthUrl);

    // Temporarily store the pending secret (not yet enabled) so enable2FA can verify it
    user.two_factor_secret = secret;
    await user.save();

    return res.status(200).json({ success: true, secret, qrCodeUrl });
  } catch (error) {
    next(error);
  }
};

exports.enable2FA = async (req, res, next) => {
  try {
    // User is already authenticated by the authenticate middleware
    if (!req.user || !req.user.id) {
      console.error('[AuthController] enable2FA called without authenticated user.');
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    const { code } = req.body;
    const userId = req.user.id;
    console.log(`[AuthController] Enabling 2FA for user: ${userId}`);

    const user = await User.findById(userId).select('+two_factor_secret');
    if (!user || !user.two_factor_secret) {
      return res.status(400).json({ success: false, message: '2FA setup not initiated. Please click Setup 2FA first.' });
    }

    const verifyResult = verifySync({ token: code, secret: user.two_factor_secret }, { window: 1 });
    if (!verifyResult || !verifyResult.valid) {
      return res.status(400).json({ success: false, message: 'Invalid verification code. Check your authenticator app.' });
    }

    user.two_factor_enabled = true;
    await user.save();

    return res.status(200).json({ success: true, message: '2FA enabled successfully.', user: publicUser(user) });
  } catch (error) {
    next(error);
  }
};

exports.disable2FA = async (req, res, next) => {
  try {
    // User is already authenticated by the authenticate middleware
    if (!req.user || !req.user.id) {
      console.error('[AuthController] disable2FA called without authenticated user.');
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    const userId = req.user.id;
    console.log(`[AuthController] Disabling 2FA for user: ${userId}`);

    const user = await User.findById(userId);
    user.two_factor_enabled = false;
    user.two_factor_secret  = null;
    await user.save();

    return res.status(200).json({ success: true, message: '2FA disabled.', user: publicUser(user) });
  } catch (error) {
    next(error);
  }
};

exports.verify2FALogin = async (req, res, next) => {
  try {
    const { preAuthToken, code } = req.body;
    if (!preAuthToken || !code) return res.status(400).json({ success: false, message: 'Pre-auth token and 2FA code are required.' });

    let decoded;
    try {
      decoded = jwt.verify(preAuthToken, JWT_SECRET);
    } catch {
      return res.status(401).json({ success: false, message: 'Login session expired. Please restart login.' });
    }

    if (!decoded.isPreAuth) return res.status(400).json({ success: false, message: 'Invalid token structure.' });

    const user = await User.findById(decoded.userId).select('+two_factor_secret');
    if (!user || !user.isActive) return res.status(404).json({ success: false, message: 'User not found' });

    const verifyResult = verifySync({ token: code, secret: user.two_factor_secret }, { window: 1 });
    if (!verifyResult || !verifyResult.valid) {
      return res.status(400).json({ success: false, message: 'Invalid 2FA code.' });
    }

    const { accessToken, refreshToken } = await createSession(user, req);
    setRefreshCookie(res, refreshToken);

    return res.status(200).json({ success: true, message: '2FA verification successful.', accessToken, refreshToken, user: publicUser(user) });
  } catch (error) {
    next(error);
  }
};

// ── Login Activity ────────────────────────────────────────────────────────────

exports.getLoginActivity = async (req, res, next) => {
  try {
    // User is already authenticated by the authenticate middleware
    if (!req.user || !req.user.id) {
      console.error('[AuthController] getLoginActivity called without authenticated user.');
      return res.status(401).json({ success: false, message: 'Unauthorized.' });
    }

    const userId = req.user.id;
    console.log(`[AuthController] Fetching login activities for user: ${userId}`);

    const sessions = await Session.find({ userId }).sort({ createdAt: -1 });
    const currentToken = req.cookies?.refreshToken || req.body.refreshToken;

    console.log(`[AuthController] ✓ Found ${sessions.length} sessions for user: ${userId}`);

    return res.status(200).json({
      success: true,
      data:    sessions.map((s) => ({
        id:         s._id,
        deviceInfo: s.deviceInfo,
        ipAddress:  s.ipAddress,
        location:   s.location,
        createdAt:  s.createdAt,
        expiresAt:  s.expiresAt,
        isCurrent:  currentToken === s.refreshToken,
      })),
    });
  } catch (error) {
    console.error('[AuthController] Error fetching login activity:', error.message);
    next(error);
  }
};

// ── OTP Audit Log (admin endpoint) ────────────────────────────────────────────

exports.getOTPAuditLog = async (req, res, next) => {
  try {
    // User is already authenticated by the authenticate middleware
    if (!req.user) {
      console.error('[AuthController] getOTPAuditLog called without authenticated user.');
      return res.status(401).json({ success: false, message: 'Unauthorized.' });
    }

    // Check if user has admin role
    if (req.user.role !== 'admin') {
      console.warn(`[AuthController] Non-admin user ${req.user.id} attempted to access OTP audit logs.`);
      return res.status(403).json({ success: false, message: 'Admin access required.' });
    }

    console.log(`[AuthController] Fetching OTP audit logs (admin: ${req.user.id})`);

    const { identifier, event, limit = 50, page = 1 } = req.query;
    const query = {};
    if (identifier) query.identifier = identifier;
    if (event)      query.event      = event;

    const logs = await OTPAuditLog.find(query)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(Number(limit));

    const total = await OTPAuditLog.countDocuments(query);

    console.log(`[AuthController] ✓ Found ${logs.length} audit logs`);

    return res.status(200).json({ success: true, data: { logs, total, page: Number(page) } });
  } catch (error) {
    console.error('[AuthController] Error fetching OTP audit logs:', error.message);
    next(error);
  }
};

/**
 * POST /auth/firebase-login
 * Body: { idToken }
 */
exports.firebaseLogin = async (req, res, next) => {
  try {
    const { idToken } = req.body;
    if (!idToken) {
      return res.status(400).json({ success: false, message: 'Firebase ID Token is required.' });
    }

    // Verify Firebase ID Token
    let decodedToken;
    try {
      decodedToken = await admin.auth().verifyIdToken(idToken);
    } catch (verifyError) {
      console.error('[FirebaseLogin] Token verification failed:', verifyError.message);
      return res.status(401).json({
        success: false,
        message: 'Invalid or expired Firebase ID token.',
        error: verifyError.message,
      });
    }

    const { uid, phone_number } = decodedToken;
    
    // We expect phone_number to be present in the token for Phone Auth
    if (!phone_number) {
      return res.status(400).json({
        success: false,
        message: 'Verified credentials do not contain a phone number.',
      });
    }

    // Lookup user in MongoDB by firebaseUid or phone_number
    let user = await User.findOne({
      $or: [
        { firebaseUid: uid },
        { phone_number: phone_number }
      ]
    });

    let isNewUser = false;

    if (!user) {
      // Create new user in EShop
      isNewUser = true;
      user = await User.create({
        firebaseUid: uid,
        phone_number: phone_number,
        is_phone_verified: true,
        name: `EShop User ${phone_number.slice(-4)}`, // Default name with last 4 digits
        role: 'user',
        isActive: true,
      });
      console.log(`[FirebaseLogin] New user registered: ${phone_number}`);
    } else {
      // Link firebaseUid if not set yet
      let modified = false;
      if (!user.firebaseUid) {
        user.firebaseUid = uid;
        modified = true;
      }
      if (!user.is_phone_verified) {
        user.is_phone_verified = true;
        modified = true;
      }
      if (modified) {
        await user.save();
      }
      console.log(`[FirebaseLogin] Existing user authenticated: ${phone_number}`);
    }

    // Check account status
    if (!user.isActive) {
      return res.status(403).json({
        success: false,
        message: 'User account is deactivated.',
      });
    }

    // Check if TOTP 2FA is enabled for this user (same gate as email/password login)
    if (user.two_factor_enabled) {
      const preAuthToken = jwt.sign(
        { userId: user._id, isPreAuth: true },
        JWT_SECRET,
        { expiresIn: '5m' }
      );
      return res.status(200).json({
        success: true,
        requires2FA: true,
        preAuthToken,
        message: 'Two-Factor Authentication is enabled. Please provide your TOTP code.',
      });
    }

    // Issue local JWT Access Token and Refresh Token
    const { accessToken, refreshToken } = await createSession(user, req);
    setRefreshCookie(res, refreshToken);

    return res.status(isNewUser ? 201 : 200).json({
      success: true,
      message: isNewUser ? 'Account created and logged in successfully!' : 'Login successful!',
      accessToken,
      refreshToken,
      user: publicUser(user, { isNewUser }),
    });

  } catch (error) {
    next(error);
  }
};

