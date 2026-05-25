/**
 * Push Notification Service — Firebase Cloud Messaging (FCM)
 * In development or when credentials are missing: simulates by logging to console.
 * In production with valid FCM_* env vars: sends real push via firebase-admin SDK.
 */

let firebaseApp = null;

const isConfigured = () =>
  process.env.FCM_PROJECT_ID &&
  process.env.FCM_CLIENT_EMAIL &&
  process.env.FCM_PRIVATE_KEY &&
  !process.env.FCM_PROJECT_ID.includes('your_firebase');

const getFirebaseApp = () => {
  if (!firebaseApp && isConfigured()) {
    const admin = require('firebase-admin');
    if (!admin.apps.length) {
      firebaseApp = admin.initializeApp({
        credential: admin.credential.cert({
          projectId: process.env.FCM_PROJECT_ID,
          clientEmail: process.env.FCM_CLIENT_EMAIL,
          privateKey: process.env.FCM_PRIVATE_KEY.replace(/\\n/g, '\n'),
        }),
      });
    } else {
      firebaseApp = admin.apps[0];
    }
  }
  return firebaseApp;
};

/**
 * Send a push notification to a specific device token.
 * @param {Object} opts
 * @param {string} opts.token   - FCM device registration token
 * @param {string} opts.title   - Notification title
 * @param {string} opts.body    - Notification body
 * @param {Object} opts.data    - Optional key-value payload for the app
 */
const sendPush = async ({ token, title, body, data = {} }) => {
  if (!token) {
    // No device token stored for user — silently skip
    return { skipped: true, reason: 'no_token' };
  }

  const app = getFirebaseApp();

  if (!app) {
    // Simulation mode
    console.log('\n====== [NotificationService] 🔔 PUSH SIMULATION ======');
    console.log(`TOKEN: ${token.substring(0, 20)}...`);
    console.log(`TITLE: ${title}`);
    console.log(`BODY:  ${body}`);
    console.log(`DATA:  ${JSON.stringify(data)}`);
    console.log('======================================================\n');
    return { simulated: true, messageId: `sim-push-${Date.now()}` };
  }

  const admin = require('firebase-admin');
  const message = {
    notification: { title, body },
    data: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, String(v)])),
    token,
    android: {
      notification: {
        clickAction: 'FLUTTER_NOTIFICATION_CLICK',
        priority: 'HIGH',
        sound: 'default',
      },
    },
    apns: {
      payload: {
        aps: { sound: 'default', badge: 1 },
      },
    },
  };

  const response = await admin.messaging(app).send(message);
  console.log(`[NotificationService] Push sent: ${response}`);
  return { messageId: response };
};

/**
 * Send push notifications to multiple device tokens at once.
 */
const sendMulticastPush = async ({ tokens, title, body, data = {} }) => {
  if (!tokens || tokens.length === 0) return { skipped: true };

  const app = getFirebaseApp();
  if (!app) {
    console.log(`\n[NotificationService] 🔔 PUSH MULTICAST SIMULATION → ${tokens.length} tokens: ${title}`);
    return { simulated: true };
  }

  const admin = require('firebase-admin');
  const message = {
    notification: { title, body },
    data: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, String(v)])),
    tokens,
  };
  const response = await admin.messaging(app).sendEachForMulticast(message);
  return { successCount: response.successCount, failureCount: response.failureCount };
};

// ── Push Notification Templates ───────────────────────────────────────────────

const pushTemplates = {
  order_created: ({ orderNumber }) => ({
    title: '🛍️ Order Confirmed!',
    body: `Your order #${orderNumber} has been placed successfully. We're preparing it!`,
    data: { type: 'order_created', orderNumber },
  }),

  payment_success: ({ orderNumber, amount }) => ({
    title: '💳 Payment Successful!',
    body: `₹${Number(amount).toFixed(2)} received for order #${orderNumber}.`,
    data: { type: 'payment_success', orderNumber },
  }),

  delivery_update: ({ orderNumber, status }) => ({
    title: status === 'delivered' ? '📦 Package Delivered!' : '🚚 Order Update',
    body: status === 'shipped'
      ? `Your order #${orderNumber} is on the way!`
      : status === 'delivered'
        ? `Order #${orderNumber} has been delivered. Enjoy!`
        : `Order #${orderNumber} status: ${status}`,
    data: { type: 'delivery_update', orderNumber, status },
  }),

  offer: ({ title, couponCode }) => ({
    title: `🎉 ${title}`,
    body: couponCode ? `Use code ${couponCode} to claim your discount!` : 'Check out the latest deals!',
    data: { type: 'offer', couponCode: couponCode || '' },
  }),
};

module.exports = { sendPush, sendMulticastPush, pushTemplates };
