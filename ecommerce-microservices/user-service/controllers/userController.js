const { validationResult } = require('express-validator');
const userService = require('../services/userService');
const jwt = require('jsonwebtoken');

// POST /api/users/register
const register = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation error',
        errors: errors.array(),
      });
    }

    const { user, token } = await userService.registerUser(req.body);

    res.status(201).json({
      success: true,
      message: 'User registered successfully',
      data: { user, token },
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/users/login
const login = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation error',
        errors: errors.array(),
      });
    }

    const result = await userService.loginUser(req.body);

    if (result.twoFactorRequired) {
      return res.status(200).json({
        success: true,
        message: 'Two-factor authentication required',
        data: {
          twoFactorRequired: true,
          preAuthToken: result.preAuthToken,
          methods: result.methods,
          user: result.user,
        },
      });
    }

    res.status(200).json({
      success: true,
      message: 'Login successful',
      data: { user: result.user, token: result.token },
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/users/profile
const getProfile = async (req, res, next) => {
  try {
    if (!req.user || !req.user.id) {
      console.error('[UserController] ✗ getProfile called without authenticated user. req.user:', req.user);
      return res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
    }

    console.log(`[UserController] Fetching profile for user: ${req.user.id}`);
    const user = await userService.getUserById(req.user.id);
    
    console.log(`[UserController] ✓ Profile retrieved successfully for user: ${req.user.id}`);
    res.status(200).json({
      success: true,
      message: 'Profile retrieved',
      data: { user },
    });
  } catch (error) {
    console.error(`[UserController] ✗ Error fetching profile:`, error.message);
    next(error);
  }
};

// PUT /api/users/profile
const updateProfile = async (req, res, next) => {
  try {
    const user = await userService.updateUserProfile(req.user.id, req.body);
    res.status(200).json({
      success: true,
      message: 'Profile updated',
      data: { user },
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/users (admin)
const getAllUsers = async (req, res, next) => {
  try {
    const users = await userService.getAllUsers();
    res.status(200).json({
      success: true,
      message: 'Users retrieved',
      data: { users, count: users.length },
    });
  } catch (error) {
    next(error);
  }
};

// PATCH /api/users/:id/status (admin)
const updateUserStatus = async (req, res, next) => {
  try {
    const { isActive } = req.body;
    if (isActive === undefined) {
      return res.status(400).json({ success: false, message: 'isActive status is required' });
    }
    const user = await userService.updateUserStatus(req.params.id, isActive);
    res.status(200).json({
      success: true,
      message: `User status updated to ${isActive ? 'active' : 'blocked'}`,
      data: { user },
    });
  } catch (error) {
    next(error);
  }
};

// PUT /api/users/:id/role (admin)
const updateUserRole = async (req, res, next) => {
  try {
    const { role } = req.body;
    if (!role) {
      return res.status(400).json({ success: false, message: 'role is required' });
    }
    const user = await userService.updateUserRole(req.params.id, role);
    res.status(200).json({
      success: true,
      message: `User role updated to ${role}`,
      data: { user },
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/users/seller/register (authenticated user)
const registerAsSeller = async (req, res, next) => {
  try {
    const user = await userService.registerAsSeller(req.user.id);
    res.status(200).json({
      success: true,
      message: 'User elevated to seller successfully',
      data: { user },
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/users/:id (internal service-to-service call)
const getUserById = async (req, res, next) => {
  try {
    const user = await userService.getUserById(req.params.id);
    res.status(200).json({
      success: true,
      message: 'User retrieved',
      data: { user },
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/users/phone/otp/send
const sendPhoneOTP = async (req, res, next) => {
  try {
    const result = await userService.sendPhoneVerificationOTP(req.user.id);
    res.status(200).json({
      success: true,
      message: result.message,
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/users/phone/otp/verify
const verifyPhoneOTP = async (req, res, next) => {
  try {
    const { code } = req.body;
    if (!code) {
      return res.status(400).json({ success: false, message: 'OTP code is required' });
    }
    const user = await userService.verifyPhoneOTP(req.user.id, code);
    res.status(200).json({
      success: true,
      message: 'Phone number verified successfully',
      data: { user },
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/users/2fa/setup
const setup2FA = async (req, res, next) => {
  try {
    const { secret, qrCodeUrl } = await userService.setupTwoFactorAuthenticator(req.user.id);
    res.status(200).json({
      success: true,
      message: 'Two-factor authentication setup initiated',
      data: { secret, qrCodeUrl },
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/users/2fa/enable
const enable2FA = async (req, res, next) => {
  try {
    const { code, secret } = req.body;
    if (!code || !secret) {
      return res.status(400).json({ success: false, message: 'Code and secret are required' });
    }
    const user = await userService.enableTwoFactorAuthenticator(req.user.id, code, secret);
    res.status(200).json({
      success: true,
      message: 'Two-factor authentication enabled successfully',
      data: { user },
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/users/2fa/disable
const disable2FA = async (req, res, next) => {
  try {
    const user = await userService.disableTwoFactor(req.user.id);
    res.status(200).json({
      success: true,
      message: 'Two-factor authentication disabled successfully',
      data: { user },
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/users/2fa/login/sms/send
const sendLoginSMS = async (req, res, next) => {
  try {
    const { preAuthToken } = req.body;
    if (!preAuthToken) {
      return res.status(400).json({ success: false, message: 'preAuthToken is required' });
    }

    // Verify the preAuthToken
    let decoded;
    try {
      decoded = jwt.verify(preAuthToken, process.env.JWT_SECRET);
    } catch (err) {
      return res.status(401).json({ success: false, message: 'Invalid or expired login session' });
    }

    if (!decoded.isPreAuth) {
      return res.status(400).json({ success: false, message: 'Invalid token type' });
    }

    await userService.sendLogin2FAOTP(decoded.id);
    res.status(200).json({
      success: true,
      message: '2FA OTP sent to phone number',
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/users/2fa/login/verify
const verify2FALogin = async (req, res, next) => {
  try {
    const { preAuthToken, method, code } = req.body;
    if (!preAuthToken || !method || !code) {
      return res.status(400).json({
        success: false,
        message: 'preAuthToken, method, and code are required',
      });
    }

    // Verify the preAuthToken
    let decoded;
    try {
      decoded = jwt.verify(preAuthToken, process.env.JWT_SECRET);
    } catch (err) {
      return res.status(401).json({ success: false, message: 'Invalid or expired login session' });
    }

    if (!decoded.isPreAuth) {
      return res.status(400).json({ success: false, message: 'Invalid token type' });
    }

    const { user, token } = await userService.verifyTwoFactorLogin(decoded.id, method, code);

    res.status(200).json({
      success: true,
      message: 'Two-factor login successful',
      data: { user, token },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  register,
  login,
  getProfile,
  updateProfile,
  getAllUsers,
  updateUserStatus,
  updateUserRole,
  registerAsSeller,
  getUserById,
  sendPhoneOTP,
  verifyPhoneOTP,
  setup2FA,
  enable2FA,
  disable2FA,
  sendLoginSMS,
  verify2FALogin,
};
