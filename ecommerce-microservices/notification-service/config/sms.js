/**
 * SMS Service — Twilio
 * In development or when credentials are missing: simulates by logging to console.
 * In production with valid TWILIO_* env vars: sends real SMS via Twilio API.
 */

let twilioClient = null;

const isConfigured = () =>
  process.env.TWILIO_ACCOUNT_SID &&
  process.env.TWILIO_AUTH_TOKEN &&
  !process.env.TWILIO_ACCOUNT_SID.includes('your_twilio');

// Lazy-init Twilio client to avoid crash when not configured
const getClient = () => {
  if (!twilioClient && isConfigured()) {
    const twilio = require('twilio');
    twilioClient = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
  }
  return twilioClient;
};

/**
 * Send an SMS message.
 * @param {Object} opts
 * @param {string} opts.to   - Phone number in E.164 format, e.g. +919876543210
 * @param {string} opts.body - The SMS message body
 */
const sendSMS = async ({ to, body }) => {
  if (!to) {
    console.warn('[NotificationService] SMS skipped — no phone number provided');
    return { skipped: true };
  }

  const client = getClient();

  if (!client) {
    // Simulation mode
    console.log('\n====== [NotificationService] 📱 SMS SIMULATION ======');
    console.log(`TO:   ${to}`);
    console.log(`MSG:  ${body}`);
    console.log('=====================================================\n');
    return { simulated: true, sid: `sim-sms-${Date.now()}` };
  }

  // Real Twilio send
  const message = await client.messages.create({
    body,
    from: process.env.TWILIO_FROM_NUMBER,
    to,
  });
  console.log(`[NotificationService] SMS sent: ${message.sid}`);
  return { sid: message.sid };
};

// ── SMS Message Templates ─────────────────────────────────────────────────────

const smsTemplates = {
  order_created: ({ orderNumber, totalAmount }) =>
    `EShop: Your order #${orderNumber} is confirmed! Total: ₹${Number(totalAmount).toFixed(2)}. Track your order in the app.`,

  payment_success: ({ orderNumber, amount }) =>
    `EShop: Payment of ₹${Number(amount).toFixed(2)} received for order #${orderNumber}. Thank you!`,

  delivery_update: ({ orderNumber, status }) => {
    const statusText = {
      processing: 'is being processed',
      shipped: 'is on the way',
      delivered: 'has been delivered',
      cancelled: 'has been cancelled',
    }[status] || 'status updated';
    return `EShop: Your order #${orderNumber} ${statusText}. Check the app for details.`;
  },

  otp: ({ otp, expiresMinutes = 5 }) =>
    `EShop OTP: ${otp}. Valid for ${expiresMinutes} minutes. DO NOT share this with anyone.`,

  offer: ({ couponCode, discount }) =>
    `EShop Offer: Get ${discount} off! Use code ${couponCode} at checkout. Shop now: localhost:5173`,
};

module.exports = { sendSMS, smsTemplates };
