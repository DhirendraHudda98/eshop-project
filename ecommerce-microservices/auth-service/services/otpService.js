const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const OTP = require('../models/OTP');
const OTPAuditLog = require('../models/OTPAuditLog');
const User = require('../models/User');
const cache = require('../config/redis');
const { sendSMS } = require('../config/smsGateway');
const emailOtpService = require('./emailOtpService');

// ── Configuration ─────────────────────────────────────────────────────────────
const OTP_LENGTH        = parseInt(process.env.OTP_LENGTH            || '6');
const OTP_TTL           = parseInt(process.env.OTP_TTL_SECONDS        || '300');  // 5 min
const OTP_COOLDOWN      = parseInt(process.env.OTP_COOLDOWN_SECONDS   || '60');   // 1 min
const OTP_MAX_ATTEMPTS  = parseInt(process.env.OTP_MAX_ATTEMPTS       || '3');
const TRUSTED_DEVICE_TTL = parseInt(process.env.TRUSTED_DEVICE_TTL_DAYS || '30') * 24 * 60 * 60;

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Cryptographically secure 6-digit OTP */
const generateSecureOTP = () => {
  const min = Math.pow(10, OTP_LENGTH - 1);
  const max = Math.pow(10, OTP_LENGTH) - 1;
  return crypto.randomInt(min, max + 1).toString();
};

/** Mask identifier for safe display in API responses */
const maskIdentifier = (identifier) => {
  if (!identifier) return '****';
  if (identifier.includes('@')) {
    // Email: user@domain.com → u***@domain.com
    const [local, domain] = identifier.split('@');
    return `${local[0]}***@${domain}`;
  }
  // Phone: +919876543210 → +91987****210
  if (identifier.length >= 10) {
    return `${identifier.slice(0, -7)}****${identifier.slice(-3)}`;
  }
  return `${identifier.slice(0, 2)}****`;
};

/** Redis key for OTP data */
const otpKey      = (type, id)  => `otp:${type}:${id}`;
/** Redis key for per-identifier cooldown */
const cooldownKey = (type, id)  => `otp_cooldown:${type}:${id}`;
/** Redis key for trusted device */
const trustedKey  = (userId, fingerprint) => `trusted_device:${userId}:${fingerprint}`;

/** Generate a device fingerprint from request headers */
const getDeviceFingerprint = (req) => {
  const ua = req.headers['user-agent'] || '';
  const ip = req.clientIp || req.ip || '';
  return crypto
    .createHash('sha256')
    .update(`${ua}|${ip}`)
    .digest('hex')
    .slice(0, 32);
};

/** Non-blocking audit log writer */
const audit = (data) => {
  OTPAuditLog.create(data).catch((err) =>
    console.error('[OTPService] Audit log failed:', err.message)
  );
};

// ── Core OTP Service ──────────────────────────────────────────────────────────

/**
 * Generate, store, and dispatch an OTP.
 *
 * @param {Object} opts
 * @param {string} opts.identifier  - Phone number or email
 * @param {string} opts.type        - 'login' | 'signup' | 'password_reset'
 * @param {string} [opts.channel]   - 'sms' | 'email' (auto-detected if not provided)
 * @param {string} opts.ip          - Client IP address
 * @param {string} opts.userAgent   - User agent string
 * @returns {Object} { success, maskedIdentifier, expiresInSeconds, cooldownSeconds, channel }
 */
const generateOTP = async ({ identifier, type, channel, ip, userAgent }) => {
  // 1. Determine channel from identifier if not specified
  const resolvedChannel = channel || (identifier.includes('@') ? 'email' : 'sms');

  // 2. Check cooldown (prevent resend spam)
  const ck = cooldownKey(type, identifier);
  const hasCooldown = await cache.get(ck);
  if (hasCooldown) {
    const ttl = parseInt(hasCooldown);
    audit({ identifier, type, event: 'cooldown_blocked', ipAddress: ip, userAgent, channel: resolvedChannel });
    return {
      success: false,
      code: 'COOLDOWN',
      message: `Please wait before requesting another OTP.`,
      retryAfterSeconds: ttl || OTP_COOLDOWN,
    };
  }

  // 3. Generate OTP + hash
  const otpCode = generateSecureOTP();
  const otpHash = await bcrypt.hash(otpCode, 10);

  // 4. Store in Redis with TTL (primary) + MongoDB fallback
  const rk = otpKey(type, identifier);
  await cache.set(rk, JSON.stringify({
    otpHash,
    attempts: 0,
    channel: resolvedChannel,
    issuedAt: Date.now(),
    expiresAt: Date.now() + OTP_TTL * 1000,
  }), OTP_TTL);

  // MongoDB fallback (also used for analytics)
  await OTP.deleteMany({ identifier, type });
  await OTP.create({
    identifier,
    type,
    channel: resolvedChannel,
    otpHash,
    expiresAt: new Date(Date.now() + OTP_TTL * 1000),
    requestedFromIp: ip,
  });

  // 5. Set cooldown key (stores remaining seconds as value)
  await cache.set(ck, OTP_COOLDOWN.toString(), OTP_COOLDOWN);

  // 6. Dispatch OTP — with SMS→Email fallback
  let dispatchedChannel = resolvedChannel;
  let dispatchError = null;

  if (resolvedChannel === 'sms') {
    try {
      const smsBody = `Your EShop ${type.replace('_', ' ')} code is ${otpCode}. Valid for ${OTP_TTL / 60} minutes. Do NOT share this OTP.`;
      await sendSMS(identifier, smsBody);
    } catch (smsErr) {
      console.warn(`[OTPService] SMS failed: ${smsErr.message} — falling back to email`);
      dispatchError = smsErr.message;
      // Fallback to email if we have it
      try {
        await emailOtpService.sendEmailOTP({ identifier, otp: otpCode, type });
        dispatchedChannel = 'email';
      } catch (emailErr) {
        console.error(`[OTPService] Email fallback also failed: ${emailErr.message}`);
        // Still succeed — OTP is stored, user can request again
      }
    }
  } else {
    // Primary channel is email
    try {
      await emailOtpService.sendEmailOTP({ identifier, otp: otpCode, type });
    } catch (emailErr) {
      console.warn(`[OTPService] Email OTP failed: ${emailErr.message}`);
      dispatchError = emailErr.message;
    }
  }

  // 7. Log the event
  audit({
    identifier,
    type,
    event: 'otp_sent',
    ipAddress: ip,
    userAgent,
    channel: dispatchedChannel,
    metadata: { reason: dispatchError ? `Fallback used: ${dispatchError}` : undefined },
  });

  return {
    success: true,
    maskedIdentifier: maskIdentifier(identifier),
    expiresInSeconds: OTP_TTL,
    cooldownSeconds: OTP_COOLDOWN,
    channel: dispatchedChannel,
  };
};

/**
 * Verify an OTP submission.
 *
 * @param {Object} opts
 * @param {string} opts.identifier     - Phone or email
 * @param {string} opts.type           - 'login' | 'signup' | 'password_reset'
 * @param {string} opts.code           - 6-digit code entered by user
 * @param {boolean} opts.rememberDevice - Issue trusted device token?
 * @param {string} opts.ip
 * @param {string} opts.userAgent
 * @param {Object} opts.req            - Express request (for device fingerprint)
 * @returns {Object} { success, userId, isNewUser, isTrustedDevice, trustedToken, attemptsLeft }
 */
const verifyOTP = async ({ identifier, type, code, rememberDevice = false, ip, userAgent, req }) => {
  const rk = otpKey(type, identifier);
  let otpData = null;

  // Load from Redis first, then MongoDB fallback
  const cached = await cache.get(rk);
  if (cached) {
    try { otpData = JSON.parse(cached); } catch (_) {}
  }

  if (!otpData) {
    // Try MongoDB fallback
    const dbRecord = await OTP.findOne({ identifier, type });
    if (dbRecord && dbRecord.expiresAt > new Date()) {
      otpData = {
        otpHash: dbRecord.otpHash,
        attempts: dbRecord.attempts,
        channel: dbRecord.channel,
      };
    }
  }

  if (!otpData) {
    audit({ identifier, type, event: 'otp_expired', ipAddress: ip, userAgent });
    return {
      success: false,
      code: 'OTP_EXPIRED',
      message: 'OTP has expired or was not found. Please request a new one.',
    };
  }

  // Attempt limit check
  if (otpData.attempts >= OTP_MAX_ATTEMPTS) {
    await cache.del(rk);
    await OTP.deleteMany({ identifier, type });
    audit({ identifier, type, event: 'otp_max_attempts', ipAddress: ip, userAgent, metadata: { attemptsLeft: 0 } });
    return {
      success: false,
      code: 'MAX_ATTEMPTS',
      message: 'Too many incorrect attempts. This OTP has been invalidated. Please request a new one.',
      attemptsLeft: 0,
    };
  }

  // Verify the code
  const isMatch = await bcrypt.compare(code, otpData.otpHash);

  if (!isMatch) {
    // Increment attempts
    otpData.attempts += 1;
    const remaining = OTP_MAX_ATTEMPTS - otpData.attempts;

    // Update Redis
    const remainingTtl = otpData.expiresAt
      ? Math.max(0, Math.floor((otpData.expiresAt - Date.now()) / 1000))
      : OTP_TTL;
    await cache.set(rk, JSON.stringify(otpData), remainingTtl || 1);

    // Update MongoDB
    await OTP.updateOne({ identifier, type }, { $inc: { attempts: 1 } });

    // Lock account if this is the final attempt and user exists
    if (remaining === 0) {
      const user = await User.findOne(
        identifier.includes('@') ? { email: identifier } : { phone_number: identifier }
      );
      if (user) {
        user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
        if (user.failedLoginAttempts >= OTP_MAX_ATTEMPTS) {
          user.lockUntil = new Date(Date.now() + 15 * 60 * 1000);
          user.failedLoginAttempts = 0;
          await user.save();
          audit({ identifier, type, event: 'account_locked', ipAddress: ip, userAgent, metadata: { lockDurationMinutes: 15 } });
          return {
            success: false,
            code: 'ACCOUNT_LOCKED',
            message: 'Account locked for 15 minutes due to repeated failed attempts.',
            attemptsLeft: 0,
          };
        }
        await user.save();
      }

      audit({ identifier, type, event: 'otp_max_attempts', ipAddress: ip, userAgent, metadata: { attemptsLeft: 0 } });
    } else {
      audit({ identifier, type, event: 'otp_failed', ipAddress: ip, userAgent, metadata: { attemptsLeft: remaining } });
    }

    return {
      success: false,
      code: 'WRONG_OTP',
      message: `Invalid OTP. ${remaining} attempt${remaining !== 1 ? 's' : ''} remaining.`,
      attemptsLeft: remaining,
    };
  }

  // ✅ Correct OTP — clean up
  await cache.del(rk);
  await OTP.deleteMany({ identifier, type });

  // Find or create user
  const query = identifier.includes('@') ? { email: identifier.toLowerCase() } : { phone_number: identifier };
  let user = await User.findOne(query);
  let isNewUser = false;

  if (!user) {
    const createData = { ...query };
    if (!identifier.includes('@')) createData.is_phone_verified = true;
    user = await User.create(createData);
    isNewUser = true;
  } else {
    // Clear lockout state on successful OTP verification
    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    if (!identifier.includes('@')) user.is_phone_verified = true;
    await user.save();
  }

  // Handle trusted device
  let trustedToken = null;
  let isTrustedDevice = false;

  if (rememberDevice && req) {
    const fingerprint = getDeviceFingerprint(req);
    const tk = trustedKey(user._id.toString(), fingerprint);
    trustedToken = crypto.randomBytes(32).toString('hex');
    await cache.set(tk, trustedToken, TRUSTED_DEVICE_TTL);

    audit({
      identifier,
      type,
      event: 'trusted_device_issued',
      ipAddress: ip,
      userAgent,
      metadata: { reason: 'User opted in to remember device' },
    });
    isTrustedDevice = true;
  }

  audit({ identifier, type, event: 'otp_verified', ipAddress: ip, userAgent, metadata: { isNewUser } });

  return {
    success: true,
    user,
    isNewUser,
    isTrustedDevice,
    trustedToken,
  };
};

/**
 * Check whether the request is coming from a trusted device.
 * @returns {boolean}
 */
const isTrustedDevice = async (userId, req) => {
  if (!userId || !req) return false;
  const fingerprint = getDeviceFingerprint(req);
  const tk = trustedKey(userId.toString(), fingerprint);
  const stored = await cache.get(tk);
  return !!stored;
};

/**
 * Revoke a trusted device token for this user+device.
 */
const revokeTrustedDevice = async (userId, req) => {
  if (!userId || !req) return;
  const fingerprint = getDeviceFingerprint(req);
  const tk = trustedKey(userId.toString(), fingerprint);
  await cache.del(tk);
};

module.exports = {
  generateOTP,
  verifyOTP,
  isTrustedDevice,
  revokeTrustedDevice,
  maskIdentifier,
  getDeviceFingerprint,
};
