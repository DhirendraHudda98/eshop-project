const User = require('../models/User');

/**
 * Middleware to ensure the user's phone number is verified.
 */
const requirePhoneVerified = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user || !user.is_phone_verified) {
      return res.status(403).json({
        success: false,
        message: 'Access denied. A verified phone number is required to perform this action.',
      });
    }
    next();
  } catch (error) {
    next(error);
  }
};

/**
 * Middleware to require that Two-Factor Authentication (2FA) is enabled on the user's account
 * before accessing highly-sensitive endpoints (e.g. payout setup, modifying security parameters).
 */
const require2FAEnabled = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user || !user.two_factor_enabled) {
      return res.status(403).json({
        success: false,
        message: 'Access denied. Two-Factor Authentication must be enabled to access this resource.',
      });
    }
    next();
  } catch (error) {
    next(error);
  }
};

module.exports = {
  requirePhoneVerified,
  require2FAEnabled,
};
