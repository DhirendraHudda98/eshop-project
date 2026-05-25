const axios = require('axios');
const { v4: uuidv4 } = require('uuid');
const { pool } = require('../config/db');

// Initialize Stripe (will handle mock fallback gracefully if keys are placeholders)
let stripe;
const isMockMode = !process.env.STRIPE_SECRET_KEY || process.env.STRIPE_SECRET_KEY.includes('Mock');

if (isMockMode) {
  console.log('[PaymentService] Stripe is running in MOCK mode. Valid credentials not supplied.');
} else {
  stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
  console.log('[PaymentService] Stripe client initialized successfully.');
}

/**
 * Notifies the Order Service about the payment outcome (S2S)
 */
const updateOrderPayment = async (orderId, paymentStatus, paymentId) => {
  try {
    const url = `${process.env.ORDER_SERVICE_URL}/api/orders/${orderId}/payment`;
    console.log(`[PaymentService] Sending S2S status update to Order Service at ${url} Status: ${paymentStatus}`);
    
    await axios.patch(
      url,
      { paymentStatus, paymentId },
      {
        headers: {
          'Content-Type': 'application/json',
          'x-internal-key': process.env.INTERNAL_SERVICE_SECRET || 'super_secret_s2s_token',
        },
        timeout: 5000,
      }
    );
    console.log(`[PaymentService] Order Service acknowledged update for order ${orderId}`);
  } catch (error) {
    console.error(`[PaymentService] Failed to notify Order Service for order ${orderId}:`, error.message);
  }
};

/**
 * Creates a Stripe Checkout Session or Mock Checkout Session
 */
const createPaymentSession = async ({ orderId, userId, amount, currency }) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const paymentId = 'PAY-' + uuidv4().split('-')[0].toUpperCase();
    const formattedCurrency = (currency || 'USD').toLowerCase();
    
    let sessionId = `sess_${uuidv4().replace(/-/g, '')}`;
    let checkoutUrl = `http://localhost:3005/api/payment/mock-checkout/${sessionId}`;

    if (!isMockMode) {
      try {
        const unitAmount = Math.round(amount * 100); // Stripe expects amounts in cents/smallest units
        const session = await stripe.checkout.sessions.create({
          payment_method_types: ['card'],
          line_items: [
            {
              price_data: {
                currency: formattedCurrency,
                product_data: {
                  name: `Order #${orderId}`,
                  description: `eShop Microservices Payment Session`,
                },
                unit_amount: unitAmount,
              },
              quantity: 1,
            },
          ],
          mode: 'payment',
          success_url: `${process.env.CLIENT_URL || 'http://localhost:3000'}/checkout/success?session_id={CHECKOUT_SESSION_ID}&order_id=${orderId}`,
          cancel_url: `${process.env.CLIENT_URL || 'http://localhost:3000'}/checkout/cancel?order_id=${orderId}`,
          metadata: {
            orderId,
            userId,
            paymentId,
          },
        });
        sessionId = session.id;
        checkoutUrl = session.url;
      } catch (stripeErr) {
        console.error('[PaymentService] Stripe creation failed, falling back to mock: ', stripeErr.message);
      }
    }

    // Store the pending payment details in MySQL
    await connection.query(
      'INSERT INTO payments (payment_id, order_id, user_id, amount, currency, status, stripe_session_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [paymentId, orderId, userId, amount, formattedCurrency.toUpperCase(), 'PENDING', sessionId]
    );

    await connection.commit();
    console.log(`[PaymentService] Created Payment Session ${paymentId} for Order ${orderId} (Status: PENDING)`);
    
    return {
      success: true,
      paymentId,
      sessionId,
      url: checkoutUrl,
      isMock: isMockMode,
    };
  } catch (error) {
    await connection.rollback();
    console.error(`[PaymentService] Transaction rolled back for Order ${orderId}: ${error.message}`);
    throw error;
  } finally {
    connection.release();
  }
};

/**
 * Handles Webhook Events from Stripe (with signature validation)
 */
const processStripeWebhook = async (signature, rawBody) => {
  if (isMockMode) {
    throw new Error('Webhook processing not available in mock mode. Use /api/payment/mock-trigger instead.');
  }

  let event;
  try {
    event = stripe.webhooks.constructEvent(
      rawBody,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET
    );
  } catch (err) {
    console.error(`[PaymentService Webhook] Signature verification failed: ${err.message}`);
    const error = new Error(`Webhook Signature Verification Failed: ${err.message}`);
    error.statusCode = 400;
    throw error;
  }

  const session = event.data.object;
  const stripeSessionId = session.id;

  if (event.type === 'checkout.session.completed') {
    return await confirmPaymentBySession(stripeSessionId, session.payment_intent);
  } else if (event.type === 'checkout.session.expired') {
    return await failPaymentBySession(stripeSessionId, 'Checkout session expired');
  }

  return { received: true, ignored: true, type: event.type };
};

/**
 * Helper: Confirms a payment in MySQL database and updates the Order Service
 */
const confirmPaymentBySession = async (stripeSessionId, transactionId) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    // 1. Lock the payment row using SELECT ... FOR UPDATE
    const [rows] = await connection.query(
      'SELECT id, payment_id, order_id, status FROM payments WHERE stripe_session_id = ? FOR UPDATE',
      [stripeSessionId]
    );

    if (rows.length === 0) {
      console.warn(`[PaymentService] Payment not found for Stripe session: ${stripeSessionId}`);
      await connection.commit();
      return { success: false, reason: 'Session not found' };
    }

    const payment = rows[0];

    // 2. Check if payment is already processed to avoid double triggers
    if (payment.status !== 'PENDING') {
      console.log(`[PaymentService] Payment ${payment.payment_id} is already processed (Status: ${payment.status})`);
      await connection.commit();
      return { success: true, alreadyProcessed: true };
    }

    // 3. Update payment status to SUCCESS
    await connection.query(
      'UPDATE payments SET status = ?, transaction_id = ? WHERE id = ?',
      ['SUCCESS', transactionId || `txn_${uuidv4().replace(/-/g, '')}`, payment.id]
    );

    await connection.commit();
    console.log(`[PaymentService] Payment ${payment.payment_id} confirmed (SUCCESS) for Order ${payment.order_id}`);

    // 4. Notify Order Service (non-blocking, executed post-commit)
    updateOrderPayment(payment.order_id, 'paid', payment.payment_id);

    return { success: true, paymentId: payment.payment_id, orderId: payment.order_id };
  } catch (error) {
    await connection.rollback();
    console.error(`[PaymentService] Error confirming payment for session ${stripeSessionId}: ${error.message}`);
    throw error;
  } finally {
    connection.release();
  }
};

/**
 * Helper: Fails a payment in MySQL database and updates the Order Service
 */
const failPaymentBySession = async (stripeSessionId, reason) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    // Lock payment row
    const [rows] = await connection.query(
      'SELECT id, payment_id, order_id, status FROM payments WHERE stripe_session_id = ? FOR UPDATE',
      [stripeSessionId]
    );

    if (rows.length === 0) {
      await connection.commit();
      return { success: false, reason: 'Session not found' };
    }

    const payment = rows[0];

    if (payment.status !== 'PENDING') {
      await connection.commit();
      return { success: true, alreadyProcessed: true };
    }

    // Update payment status to FAILED
    await connection.query(
      'UPDATE payments SET status = ?, failure_reason = ? WHERE id = ?',
      ['FAILED', reason || 'Payment failed', payment.id]
    );

    await connection.commit();
    console.log(`[PaymentService] Payment ${payment.payment_id} marked as FAILED for Order ${payment.order_id}`);

    // Notify Order Service
    updateOrderPayment(payment.order_id, 'failed', payment.payment_id);

    return { success: true, paymentId: payment.payment_id, orderId: payment.order_id };
  } catch (error) {
    await connection.rollback();
    console.error(`[PaymentService] Error failing payment for session ${stripeSessionId}: ${error.message}`);
    throw error;
  } finally {
    connection.release();
  }
};

/**
 * Refund a payment by payment ID and update the linked order.
 */
const refundPaymentByPaymentId = async (paymentId, userId, isAdmin = false, reason) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const [rows] = await connection.query(
      isAdmin
        ? 'SELECT id, payment_id, order_id, status FROM payments WHERE payment_id = ? FOR UPDATE'
        : 'SELECT id, payment_id, order_id, status FROM payments WHERE payment_id = ? AND user_id = ? FOR UPDATE',
      isAdmin ? [paymentId] : [paymentId, userId]
    );

    if (rows.length === 0) {
      await connection.commit();
      return { success: false, reason: 'Payment not found' };
    }

    const payment = rows[0];

    if (payment.status === 'REFUNDED') {
      await connection.commit();
      return { success: true, alreadyProcessed: true, paymentId: payment.payment_id, orderId: payment.order_id };
    }

    if (!['SUCCESS', 'PENDING'].includes(payment.status)) {
      await connection.commit();
      return { success: false, reason: `Payment cannot be refunded from status ${payment.status}` };
    }

    await connection.query(
      'UPDATE payments SET status = ? WHERE id = ?',
      ['REFUNDED', payment.id]
    );

    await connection.commit();
    console.log(`[PaymentService] Payment ${payment.payment_id} marked as REFUNDED for Order ${payment.order_id}`);

    updateOrderPayment(payment.order_id, 'refunded', payment.payment_id).catch(() => {});

    return {
      success: true,
      paymentId: payment.payment_id,
      orderId: payment.order_id,
      status: 'REFUNDED',
      reason: reason || 'Refund processed',
    };
  } catch (error) {
    await connection.rollback();
    console.error(`[PaymentService] Error refunding payment ${paymentId}: ${error.message}`);
    throw error;
  } finally {
    connection.release();
  }
};

/**
 * Retrieves payment details by Order ID
 */
const getPaymentByOrderId = async (orderId, userId, isAdmin = false) => {
  const [rows] = await pool.query(
    isAdmin 
      ? 'SELECT * FROM payments WHERE order_id = ?' 
      : 'SELECT * FROM payments WHERE order_id = ? AND user_id = ?',
    [orderId, userId]
  );
  
  if (rows.length === 0) {
    const error = new Error(`Payment details not found for Order ID: ${orderId}`);
    error.statusCode = 404;
    throw error;
  }
  
  return rows[0];
};

module.exports = {
  createPaymentSession,
  processStripeWebhook,
  confirmPaymentBySession,
  failPaymentBySession,
  refundPaymentByPaymentId,
  getPaymentByOrderId,
};
