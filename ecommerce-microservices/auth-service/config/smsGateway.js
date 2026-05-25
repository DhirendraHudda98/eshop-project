const axios = require('axios');

// Simulated or real SMS Gateway service logger
const logSMS = (phoneNumber, message, status, error = null) => {
  console.log(`\n======================================================`);
  console.log(`[SMS Gateway Tracker] - ${new Date().toISOString()}`);
  console.log(`To:      ${phoneNumber}`);
  console.log(`Status:  ${status.toUpperCase()}`);
  console.log(`Message: "${message}"`);
  if (error) {
    console.error(`Error details: ${error}`);
  }
  console.log(`======================================================\n`);
};

// Retry handler with exponential backoff
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const sendSMSRaw = async (phoneNumber, message) => {
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const fromNumber = process.env.TWILIO_PHONE_NUMBER;

  // 1. If real Twilio credentials are provided, use Twilio API
  if (accountSid && authToken && fromNumber) {
    const twilio = require('twilio');
    const client = twilio(accountSid, authToken);
    await client.messages.create({
      body: message,
      from: fromNumber,
      to: phoneNumber,
    });
    return { provider: 'Twilio', success: true };
  }

  // 2. Fallback: Check if there is an active local Notification Service to forward to
  const notificationServiceUrl = process.env.NOTIFICATION_SERVICE_URL || 'http://localhost:3006';
  if (notificationServiceUrl) {
    try {
      await axios.post(`${notificationServiceUrl}/api/notifications/sms`, {
        phoneNumber,
        message,
      }, { timeout: 3000 });
      return { provider: 'NotificationService', success: true };
    } catch (err) {
      // Just log and continue to terminal backup
      console.warn(`[SMS Gateway] Forwarding to Notification Service failed: ${err.message}`);
    }
  }

  // 3. Fallback: Log beautifully to terminal for development ease
  return { provider: 'ConsoleMock', success: true };
};

const sendSMSWithRetries = async (phoneNumber, message, retries = 3, delay = 1000) => {
  let attempt = 0;
  while (attempt < retries) {
    try {
      attempt++;
      const result = await sendSMSRaw(phoneNumber, message);
      logSMS(phoneNumber, message, `delivered via ${result.provider}`);
      return true;
    } catch (error) {
      console.error(`[SMS Gateway] Failed attempt ${attempt}/${retries} to send SMS to ${phoneNumber}: ${error.message}`);
      if (attempt >= retries) {
        logSMS(phoneNumber, message, 'failed', error.message);
        throw new Error(`SMS Delivery failed after ${retries} attempts: ${error.message}`);
      }
      // Exponential backoff delay
      const backoffDelay = delay * Math.pow(2, attempt);
      console.log(`[SMS Gateway] Retrying in ${backoffDelay}ms...`);
      await wait(backoffDelay);
    }
  }
};

module.exports = {
  sendSMS: sendSMSWithRetries,
};
