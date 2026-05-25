const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { generateSecret, generateURI, verifySync } = require('otplib');
const QRCode = require('qrcode');
const OTP = require('../models/OTP');

/**
 * Generate a random 6-digit numeric OTP
 */
const generateNumericOTP = () => {
  return crypto.randomInt(100000, 999999).toString();
};

/**
 * Mock/Integration SMS Sender
 * In production, this can send via Twilio or invoke the notification-service.
 */
const sendSMS = async (phoneNumber, message) => {
  console.log(`\n======================================================`);
  console.log(`[SMS Service] Sending SMS to ${phoneNumber}:`);
  console.log(`Message: "${message}"`);
  console.log(`======================================================\n`);
  
  // Optionally, if notification service URL is present, send request
  if (process.env.NOTIFICATION_SERVICE_URL) {
    try {
      const axios = require('axios');
      await axios.post(`${process.env.NOTIFICATION_SERVICE_URL}/api/notifications/sms`, {
        phoneNumber,
        message
      });
      console.log(`[SMS Service] Forwarded SMS notification to Notification Service.`);
    } catch (err) {
      console.error(`[SMS Service] Failed to send SMS via Notification Service: ${err.message}`);
    }
  }
  return true;
};

/**
 * Send and store an OTP for SMS verification or login
 */
const sendOTP = async (user, type) => {
  const phone = user.phone_number || user.phone;
  if (!phone) {
    const error = new Error('No phone number registered for this user');
    error.statusCode = 400;
    throw error;
  }

  // Delete any existing unused OTPs of the same type for this user
  await OTP.deleteMany({ userId: user._id, type });

  const rawOtp = generateNumericOTP();
  const salt = await bcrypt.genSalt(10);
  const otpHash = await bcrypt.hash(rawOtp, salt);

  // Set expiry to 5 minutes from now
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

  await OTP.create({
    userId: user._id,
    type,
    otpHash,
    expiresAt,
  });

  const message = `Your EShop security code is ${rawOtp}. Valid for 5 minutes. Do not share this code.`;
  await sendSMS(phone, message);

  return { success: true, message: 'OTP sent successfully' };
};

/**
 * Verify a received SMS OTP
 */
const verifyOTP = async (userId, type, code) => {
  const otpRecord = await OTP.findOne({ userId, type });
  
  if (!otpRecord) {
    const error = new Error('No active OTP found or it has expired. Please request a new one.');
    error.statusCode = 400;
    throw error;
  }

  // Check expiry
  if (new Date() > otpRecord.expiresAt) {
    await OTP.deleteOne({ _id: otpRecord._id });
    const error = new Error('OTP has expired. Please request a new one.');
    error.statusCode = 400;
    throw error;
  }

  // Check and increment attempts
  if (otpRecord.attempts >= 5) {
    await OTP.deleteOne({ _id: otpRecord._id });
    const error = new Error('Too many failed attempts. OTP has been invalidated.');
    error.statusCode = 400;
    throw error;
  }

  const isMatch = await bcrypt.compare(code, otpRecord.otpHash);
  if (!isMatch) {
    otpRecord.attempts += 1;
    await otpRecord.save();
    const error = new Error(`Invalid OTP. Attempts left: ${5 - otpRecord.attempts}`);
    error.statusCode = 400;
    throw error;
  }

  // Success: Delete verified OTP
  await OTP.deleteOne({ _id: otpRecord._id });
  return true;
};

/**
 * Generate Authenticator Secret and QR Code
 */
const generateAuthenticatorSetup = async (user) => {
  const secret = generateSecret();
  const otpauthUrl = generateURI({
    secret,
    label: user.email,
    issuer: 'EShop Microservices',
  });
  
  const qrCodeUrl = await QRCode.toDataURL(otpauthUrl);
  
  return {
    secret,
    qrCodeUrl,
    otpauthUrl,
  };
};

/**
 * Verify Authenticator TOTP token
 */
const verifyAuthenticatorToken = (token, secret) => {
  return verifySync({
    token,
    secret,
    window: 1,
  });
};

module.exports = {
  sendOTP,
  verifyOTP,
  generateAuthenticatorSetup,
  verifyAuthenticatorToken,
};
