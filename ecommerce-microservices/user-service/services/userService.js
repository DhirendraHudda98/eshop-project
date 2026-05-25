const jwt = require('jsonwebtoken');
const User = require('../models/User');
const twoFactorService = require('./twoFactorService');

// Generate JWT token
const generateToken = (user) => {
  return jwt.sign(
    { 
      id: String(user._id), // Ensure MongoDB ObjectId is converted to string
      email: user.email, 
      role: user.role, 
      name: user.name 
    },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
};

// Generate a short-lived pre-auth token for 2FA verification
const generatePreAuthToken = (user) => {
  const methods = ['authenticator'];
  if (user.phone_number && user.is_phone_verified) {
    methods.push('sms');
  }
  return jwt.sign(
    { 
      id: String(user._id), // Ensure MongoDB ObjectId is converted to string
      email: user.email, 
      isPreAuth: true, 
      methods 
    },
    process.env.JWT_SECRET,
    { expiresIn: '5m' } // 5 minutes expiry
  );
};

// Register a new user
const registerUser = async ({ name, email, password, role }) => {
  const existingUser = await User.findOne({ email });
  if (existingUser) {
    const error = new Error('Email already registered');
    error.statusCode = 409;
    throw error;
  }

  const user = await User.create({ name, email, password, role: role || 'user' });
  const token = generateToken(user);

  return { user, token };
};

// Login user
const loginUser = async ({ email, password }) => {
  // Explicitly select password, phone_number, is_phone_verified, and 2fa settings for check
  const user = await User.findOne({ email }).select('+password');
  if (!user || !user.isActive) {
    const error = new Error('Invalid credentials');
    error.statusCode = 401;
    throw error;
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    const error = new Error('Invalid credentials');
    error.statusCode = 401;
    throw error;
  }

  // Check if Two-Factor Authentication is enabled
  if (user.two_factor_enabled) {
    const preAuthToken = generatePreAuthToken(user);
    const methods = ['authenticator'];
    if (user.phone_number && user.is_phone_verified) {
      methods.push('sms');
    }
    return {
      twoFactorRequired: true,
      preAuthToken,
      methods,
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role
      }
    };
  }

  const token = generateToken(user);
  return { user, token, twoFactorRequired: false };
};

// Get user by ID
const getUserById = async (id) => {
  const user = await User.findById(id);
  if (!user) {
    const error = new Error('User not found');
    error.statusCode = 404;
    throw error;
  }
  return user;
};

// Update user profile
const updateUserProfile = async (id, updates) => {
  // Prevent role escalation through profile update
  delete updates.role;
  delete updates.password;

  const user = await User.findByIdAndUpdate(id, updates, {
    new: true,
    runValidators: true,
  });
  if (!user) {
    const error = new Error('User not found');
    error.statusCode = 404;
    throw error;
  }
  return user;
};

// Get all users (admin only)
const getAllUsers = async () => {
  return User.find().select('-password');
};

// Update user status (block/unblock)
const updateUserStatus = async (id, isActive) => {
  const user = await User.findByIdAndUpdate(
    id,
    { isActive },
    { new: true, runValidators: true }
  ).select('-password');
  if (!user) {
    const error = new Error('User not found');
    error.statusCode = 404;
    throw error;
  }
  return user;
};

// Update user role (promote/demote)
const updateUserRole = async (id, role) => {
  const user = await User.findByIdAndUpdate(
    id,
    { role },
    { new: true, runValidators: true }
  ).select('-password');
  if (!user) {
    const error = new Error('User not found');
    error.statusCode = 404;
    throw error;
  }
  return user;
};

// Register as seller (self elevation)
const registerAsSeller = async (userId) => {
  const user = await User.findByIdAndUpdate(
    userId,
    { role: 'seller' },
    { new: true, runValidators: true }
  ).select('-password');
  if (!user) {
    const error = new Error('User not found');
    error.statusCode = 404;
    throw error;
  }
  return user;
};

// Send Phone Verification OTP
const sendPhoneVerificationOTP = async (userId) => {
  const user = await User.findById(userId);
  if (!user) {
    const error = new Error('User not found');
    error.statusCode = 404;
    throw error;
  }
  return twoFactorService.sendOTP(user, 'phone_verification');
};

// Verify Phone OTP
const verifyPhoneOTP = async (userId, code) => {
  const user = await User.findById(userId);
  if (!user) {
    const error = new Error('User not found');
    error.statusCode = 404;
    throw error;
  }
  await twoFactorService.verifyOTP(userId, 'phone_verification', code);
  user.is_phone_verified = true;
  await user.save();
  return user;
};

// Setup 2FA Authenticator (secret and QR code generation)
const setupTwoFactorAuthenticator = async (userId) => {
  const user = await User.findById(userId);
  if (!user) {
    const error = new Error('User not found');
    error.statusCode = 404;
    throw error;
  }
  const { secret, qrCodeUrl } = await twoFactorService.generateAuthenticatorSetup(user);
  return { secret, qrCodeUrl };
};

// Enable 2FA Authenticator (verify code and save secret)
const enableTwoFactorAuthenticator = async (userId, code, secret) => {
  const user = await User.findById(userId);
  if (!user) {
    const error = new Error('User not found');
    error.statusCode = 404;
    throw error;
  }
  const isValid = twoFactorService.verifyAuthenticatorToken(code, secret);
  if (!isValid) {
    const error = new Error('Invalid authenticator code');
    error.statusCode = 400;
    throw error;
  }
  user.two_factor_secret = secret;
  user.two_factor_enabled = true;
  await user.save();
  return user;
};

// Disable 2FA
const disableTwoFactor = async (userId) => {
  const user = await User.findById(userId);
  if (!user) {
    const error = new Error('User not found');
    error.statusCode = 404;
    throw error;
  }
  user.two_factor_enabled = false;
  user.two_factor_secret = null;
  await user.save();
  return user;
};

// Send Login 2FA OTP
const sendLogin2FAOTP = async (userId) => {
  const user = await User.findById(userId);
  if (!user) {
    const error = new Error('User not found');
    error.statusCode = 404;
    throw error;
  }
  return twoFactorService.sendOTP(user, '2fa_sms');
};

// Verify 2FA Login
const verifyTwoFactorLogin = async (userId, method, code) => {
  const user = await User.findById(userId).select('+two_factor_secret');
  if (!user || !user.isActive) {
    const error = new Error('User not found or inactive');
    error.statusCode = 404;
    throw error;
  }

  if (method === 'authenticator') {
    if (!user.two_factor_secret) {
      const error = new Error('Authenticator app 2FA is not set up');
      error.statusCode = 400;
      throw error;
    }
    const isValid = twoFactorService.verifyAuthenticatorToken(code, user.two_factor_secret);
    if (!isValid) {
      const error = new Error('Invalid authenticator code');
      error.statusCode = 400;
      throw error;
    }
  } else if (method === 'sms') {
    await twoFactorService.verifyOTP(userId, '2fa_sms', code);
  } else {
    const error = new Error('Unsupported 2FA method');
    error.statusCode = 400;
    throw error;
  }

  const token = generateToken(user);
  return { user, token };
};

module.exports = {
  registerUser,
  loginUser,
  getUserById,
  updateUserProfile,
  getAllUsers,
  updateUserStatus,
  updateUserRole,
  registerAsSeller,
  sendPhoneVerificationOTP,
  verifyPhoneOTP,
  setupTwoFactorAuthenticator,
  enableTwoFactorAuthenticator,
  disableTwoFactor,
  sendLogin2FAOTP,
  verifyTwoFactorLogin,
};
