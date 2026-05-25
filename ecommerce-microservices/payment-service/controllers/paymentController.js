const paymentService = require('../services/paymentService');

/**
 * POST /api/payments/create
 */
const createSession = async (req, res, next) => {
  try {
    const { orderId, amount, currency } = req.body;
    
    if (!orderId) {
      return res.status(400).json({ success: false, message: 'orderId is required' });
    }
    if (!amount || amount <= 0) {
      return res.status(400).json({ success: false, message: 'Valid amount is required' });
    }

    const result = await paymentService.createPaymentSession({
      orderId,
      userId: req.user.id,
      amount,
      currency: currency || 'USD',
    });

    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/payments/webhook
 * Handles actual Stripe webhook verification
 */
const stripeWebhook = async (req, res, next) => {
  try {
    const signature = req.headers['stripe-signature'];
    
    if (!signature) {
      return res.status(400).json({ success: false, message: 'Missing Stripe-Signature header' });
    }

    // Pass req.rawBody which will be configured in server.js
    const result = await paymentService.processStripeWebhook(signature, req.rawBody);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/payments/order/:orderId
 */
const getPaymentDetails = async (req, res, next) => {
  try {
    const { orderId } = req.params;
    const isAdmin = req.user.role === 'admin';
    
    const payment = await paymentService.getPaymentByOrderId(orderId, req.user.id, isAdmin);
    res.status(200).json({
      success: true,
      message: 'Payment details retrieved',
      data: payment,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/payments/:paymentId/refund
 * Marks a captured payment as refunded and notifies the order service.
 */
const refundPayment = async (req, res, next) => {
  try {
    const { paymentId } = req.params;
    const { reason } = req.body;
    const isAdmin = req.user.role === 'admin';

    if (!paymentId) {
      return res.status(400).json({ success: false, message: 'paymentId is required' });
    }

    const result = await paymentService.refundPaymentByPaymentId(
      paymentId,
      req.user.id,
      isAdmin,
      reason || 'Refund requested by customer'
    );

    if (!result.success) {
      return res.status(400).json({ success: false, message: result.reason || 'Refund could not be processed' });
    }

    res.status(200).json({
      success: true,
      message: 'Payment refunded successfully',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/payments/mock-trigger
 * Allows developers to simulate success/failure callback events
 */
const mockTrigger = async (req, res, next) => {
  try {
    const { sessionId, status, reason } = req.body;

    if (!sessionId) {
      return res.status(400).json({ success: false, message: 'sessionId is required' });
    }
    if (!['SUCCESS', 'FAILED'].includes(status)) {
      return res.status(400).json({ success: false, message: "status must be either 'SUCCESS' or 'FAILED'" });
    }

    let result;
    if (status === 'SUCCESS') {
      result = await paymentService.confirmPaymentBySession(sessionId, `txn_mock_${Date.now()}`);
    } else {
      result = await paymentService.failPaymentBySession(sessionId, reason || 'Simulated failure');
    }

    res.status(200).json({
      success: true,
      message: `Mock payment status updated to ${status}`,
      result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/payments/mock-checkout/:sessionId
 * Renders a gorgeous, responsive checkout simulation screen for seamless local development
 */
const renderMockCheckout = (req, res) => {
  const { sessionId } = req.params;
  
  const html = `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>eShop - Secure Mock Payment Gateway</title>
      <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@300;400;500;600;700&display=swap" rel="stylesheet">
      <style>
        * { box-sizing: border-box; margin: 0; padding: 0; font-family: 'Plus Jakarta Sans', sans-serif; }
        body { background: radial-gradient(circle at top right, #111827, #030712); min-height: 100vh; display: flex; align-items: center; justify-content: center; color: #f3f4f6; }
        .card { background: rgba(31, 41, 55, 0.45); backdrop-filter: blur(16px); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 24px; padding: 40px; width: 100%; max-width: 480px; box-shadow: 0 20px 40px rgba(0, 0, 0, 0.4); text-align: center; }
        .logo { font-size: 24px; font-weight: 700; background: linear-gradient(135deg, #6366f1, #a855f7); -webkit-background-clip: text; -webkit-text-fill-color: transparent; margin-bottom: 24px; letter-spacing: -0.5px; }
        h2 { font-size: 20px; font-weight: 600; margin-bottom: 12px; }
        p { font-size: 14px; color: #9ca3af; margin-bottom: 32px; line-height: 1.5; }
        .session-badge { background: rgba(99, 102, 241, 0.1); border: 1px solid rgba(99, 102, 241, 0.2); color: #818cf8; padding: 6px 12px; border-radius: 99px; font-size: 12px; font-family: monospace; display: inline-block; margin-bottom: 32px; }
        .btn { display: block; width: 100%; padding: 14px; border-radius: 12px; font-size: 15px; font-weight: 600; cursor: pointer; transition: all 0.2s ease; border: none; outline: none; text-decoration: none; margin-bottom: 16px; }
        .btn-success { background: linear-gradient(135deg, #10b981, #059669); color: white; box-shadow: 0 4px 12px rgba(16, 185, 129, 0.2); }
        .btn-success:hover { transform: translateY(-2px); box-shadow: 0 6px 16px rgba(16, 185, 129, 0.35); }
        .btn-danger { background: rgba(239, 68, 68, 0.1); border: 1px solid rgba(239, 68, 68, 0.2); color: #f87171; }
        .btn-danger:hover { background: rgba(239, 68, 68, 0.2); transform: translateY(-2px); }
        .footer { font-size: 11px; color: #4b5563; margin-top: 24px; }
      </style>
    </head>
    <body>
      <div class="card">
        <div class="logo">eShop Gateway</div>
        <h2>Secure Local Checkout</h2>
        <p>You have been redirected to the eShop Local Checkout simulator because Stripe is running in Mock Mode. Select a simulated action below to complete your checkout flow.</p>
        <div class="session-badge">Session: ${sessionId}</div>
        
        <button class="btn btn-success" onclick="triggerPayment('SUCCESS')">Authorize Payment (Success)</button>
        <button class="btn btn-danger" onclick="triggerPayment('FAILED')">Cancel Checkout (Failure)</button>
        
        <div class="footer">For development simulation purposes only.</div>
      </div>

      <script>
        async function triggerPayment(status) {
          try {
            const res = await fetch('/api/payments/mock-trigger', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                sessionId: '${sessionId}',
                status: status,
                reason: status === 'FAILED' ? 'Simulated checkout cancellation' : undefined
              })
            });
            const data = await res.json();
            alert(data.message || 'Payment simulation triggered!');
            
            // Redirect to standard success/cancel landing pages
            if (status === 'SUCCESS') {
              window.location.href = 'http://localhost:3000/checkout/success?session_id=${sessionId}';
            } else {
              window.location.href = 'http://localhost:3000/checkout/cancel';
            }
          } catch(err) {
            console.error('Trigger failed:', err);
            alert('Failed to contact gateway simulator.');
          }
        }
      </script>
    </body>
    </html>
  `;
  res.send(html);
};

module.exports = {
  createSession,
  stripeWebhook,
  getPaymentDetails,
  refundPayment,
  mockTrigger,
  renderMockCheckout,
};
