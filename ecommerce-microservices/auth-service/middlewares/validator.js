const { body, validationResult } = require('express-validator');

// Utility to handle validator results and return formatted API responses
const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array().map((err) => ({
        field: err.path,
        message: err.msg,
      })),
    });
  }
  next();
};

const sendOtpValidator = [
  body('phoneNumber')
    .optional()
    .trim()
    .matches(/^\+[1-9]\d{1,14}$/)
    .withMessage('Phone number must include country code (e.g. +919876543210)'),
  body('email')
    .optional()
    .trim()
    .isEmail()
    .withMessage('Must be a valid email address'),
  // Custom check: at least one of phoneNumber or email is required
  body().custom((_, { req }) => {
    if (!req.body.phoneNumber && !req.body.email) {
      throw new Error('Either phoneNumber or email is required');
    }
    return true;
  }),
  validate,
];

const verifyOtpValidator = [
  body('phoneNumber')
    .optional()
    .trim()
    .matches(/^\+[1-9]\d{1,14}$/)
    .withMessage('Phone number must include country code (e.g. +919876543210)'),
  body('email')
    .optional()
    .trim()
    .isEmail()
    .withMessage('Must be a valid email address'),
  // Custom check: at least one of phoneNumber or email is required
  body().custom((_, { req }) => {
    if (!req.body.phoneNumber && !req.body.email) {
      throw new Error('Either phoneNumber or email is required');
    }
    return true;
  }),
  body('otp')
    .trim()
    .notEmpty()
    .withMessage('OTP code is required')
    .isLength({ min: 6, max: 6 })
    .withMessage('OTP must be exactly 6 digits')
    .isNumeric()
    .withMessage('OTP must be numeric only'),
  validate,
];

const passwordLoginValidator = [
  body('email')
    .optional()
    .trim()
    .isEmail()
    .withMessage('Must be a valid email'),
  body('phoneNumber')
    .optional()
    .trim()
    .matches(/^\+[1-9]\d{1,14}$/)
    .withMessage('Phone number must include country code'),
  body('password')
    .notEmpty()
    .withMessage('Password is required'),
  validate,
];

const enable2faValidator = [
  body('code')
    .trim()
    .notEmpty()
    .withMessage('Verification code is required')
    .isLength({ min: 6, max: 6 })
    .withMessage('Code must be 6 digits')
    .isNumeric()
    .withMessage('Code must be numeric'),
  // NOTE: 'secret' is no longer accepted from the client.
  // The backend reads the stored secret from the DB (set during setup2FA).
  validate,
];

const registerValidator = [
  body('name')
    .trim()
    .isLength({ min: 2 })
    .withMessage('Name must be at least 2 characters'),
  body('email')
    .trim()
    .isEmail()
    .withMessage('Please provide a valid email'),
  body('password')
    .isLength({ min: 6 })
    .withMessage('Password must be at least 6 characters'),
  body('phoneNumber')
    .optional({ checkFalsy: true })
    .trim()
    .matches(/^\+[1-9]\d{1,14}$/)
    .withMessage('Phone number must include country code (e.g. +919876543210)'),
  validate,
];

module.exports = {
  sendOtpValidator,
  verifyOtpValidator,
  passwordLoginValidator,
  enable2faValidator,
  registerValidator,
};
