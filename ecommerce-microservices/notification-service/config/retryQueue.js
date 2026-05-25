const Notification = require('../models/Notification');
const { sendEmail } = require('./mailer');
const { sendSMS } = require('./sms');
const { sendPush } = require('./push');

// ── Retry Configuration ────────────────────────────────────────────────────────
const MAX_RETRIES = 3;
const RETRY_DELAYS_MS = [60_000, 300_000, 900_000]; // 1m, 5m, 15m

// ── In-Memory Retry Queue ─────────────────────────────────────────────────────
// Stores notification IDs that need to be retried.
// For production scale: replace with Redis ZSET or a persistent job queue.
let retryQueue = new Set();

/**
 * Enqueue a notification for retry.
 */
const enqueueRetry = (notificationId) => {
  retryQueue.add(notificationId.toString());
};

/**
 * Process all pending retries.
 * Called by the setInterval scheduler below.
 */
const processRetries = async () => {
  if (retryQueue.size === 0) return;

  const now = new Date();
  const ids = [...retryQueue];
  retryQueue = new Set(); // Clear queue before processing (prevent duplicates)

  for (const id of ids) {
    try {
      const notification = await Notification.findById(id);
      if (!notification) continue;
      if (notification.status === 'sent') continue; // Already succeeded
      if (notification.nextRetryAt && notification.nextRetryAt > now) {
        // Not yet time — re-enqueue
        retryQueue.add(id);
        continue;
      }

      console.log(`[RetryQueue] Retrying notification ${id} (attempt ${notification.retryCount + 1})`);

      // Re-attempt all failed channels
      const updates = { retryCount: notification.retryCount + 1 };
      let anySuccess = false;
      let anyFail = false;

      if (!notification.emailSent && notification.recipientEmail) {
        try {
          await sendEmail({
            to: notification.recipientEmail,
            subject: notification.title,
            html: `<p>${notification.message}</p>`,
          });
          updates.emailSent = true;
          anySuccess = true;
        } catch (e) {
          updates.emailError = e.message;
          anyFail = true;
        }
      }

      if (!notification.smsSent && notification.recipientPhone) {
        try {
          await sendSMS({ to: notification.recipientPhone, body: notification.message });
          updates.smsSent = true;
          anySuccess = true;
        } catch (e) {
          updates.smsError = e.message;
          anyFail = true;
        }
      }

      if (!notification.pushSent && notification.recipientFcmToken) {
        try {
          await sendPush({
            token: notification.recipientFcmToken,
            title: notification.title,
            body: notification.message,
          });
          updates.pushSent = true;
          anySuccess = true;
        } catch (e) {
          updates.pushError = e.message;
          anyFail = true;
        }
      }

      // Determine new status
      if (!anyFail) {
        updates.status = 'sent';
      } else if (updates.retryCount >= MAX_RETRIES) {
        updates.status = 'failed';
        console.warn(`[RetryQueue] Notification ${id} permanently failed after ${MAX_RETRIES} retries`);
      } else {
        updates.status = 'retrying';
        const delay = RETRY_DELAYS_MS[updates.retryCount - 1] || RETRY_DELAYS_MS[RETRY_DELAYS_MS.length - 1];
        updates.nextRetryAt = new Date(Date.now() + delay);
        retryQueue.add(id); // Re-enqueue
      }

      await Notification.findByIdAndUpdate(id, updates);
    } catch (err) {
      console.error(`[RetryQueue] Error processing retry for ${id}:`, err.message);
    }
  }
};

// ── Scheduler ─────────────────────────────────────────────────────────────────

let retryInterval = null;

/**
 * Start the retry scheduler. Call once at app startup.
 */
const startRetryScheduler = () => {
  if (retryInterval) return; // Already started
  retryInterval = setInterval(processRetries, 60_000); // Run every minute
  console.log('[RetryQueue] Retry scheduler started (interval: 60s)');

  // Also load any existing 'retrying' notifications from DB on startup
  Notification.find({ status: 'retrying' })
    .select('_id')
    .then((docs) => {
      docs.forEach((d) => retryQueue.add(d._id.toString()));
      if (docs.length > 0) {
        console.log(`[RetryQueue] Loaded ${docs.length} pending retries from database`);
      }
    })
    .catch((err) => console.error('[RetryQueue] Failed to load pending retries:', err.message));
};

const stopRetryScheduler = () => {
  if (retryInterval) {
    clearInterval(retryInterval);
    retryInterval = null;
  }
};

module.exports = { enqueueRetry, startRetryScheduler, stopRetryScheduler };
