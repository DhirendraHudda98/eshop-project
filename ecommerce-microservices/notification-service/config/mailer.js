const nodemailer = require('nodemailer');

// ── Transporter Setup ────────────────────────────────────────────────────────

const createTransporter = () => {
  if (process.env.SMTP_USER && process.env.SMTP_PASS &&
      !process.env.SMTP_USER.includes('your_email')) {
    return nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'smtp.gmail.com',
      port: Number(process.env.SMTP_PORT) || 587,
      secure: false,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
      tls: { rejectUnauthorized: false },
    });
  }
  // Fallback: ethereal (fake SMTP — development only)
  return nodemailer.createTransport({
    host: 'smtp.ethereal.email',
    port: 587,
    auth: {
      user: 'ethereal_test@ethereal.email',
      pass: 'testpassword',
    },
  });
};

const transporter = createTransporter();
const FROM = `"${process.env.EMAIL_FROM_NAME || 'EShop'}" <${process.env.EMAIL_FROM_ADDRESS || 'noreply@eshop.in'}>`;

// ── Helper ────────────────────────────────────────────────────────────────────

const wrapTemplate = (content) => `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <title>EShop Notification</title>
</head>
<body style="margin:0;padding:0;font-family:'Segoe UI',Arial,sans-serif;background:#f4f5f7;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f5f7;padding:40px 20px;">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">
        <!-- Header -->
        <tr>
          <td style="background:linear-gradient(135deg,#2563eb 0%,#1d4ed8 100%);padding:32px 40px;text-align:center;">
            <h1 style="margin:0;color:#ffffff;font-size:28px;font-weight:800;letter-spacing:-0.5px;">🛍️ EShop</h1>
            <p style="margin:6px 0 0;color:rgba(255,255,255,0.8);font-size:13px;">India's Premier Shopping Platform</p>
          </td>
        </tr>
        <!-- Body -->
        <tr><td style="padding:40px;">${content}</td></tr>
        <!-- Footer -->
        <tr>
          <td style="background:#f8fafc;padding:24px 40px;border-top:1px solid #e2e8f0;text-align:center;">
            <p style="margin:0;color:#94a3b8;font-size:12px;">© ${new Date().getFullYear()} EShop. All rights reserved.</p>
            <p style="margin:4px 0 0;color:#94a3b8;font-size:11px;">This is an automated message. Please do not reply to this email.</p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

// ── Email Templates ───────────────────────────────────────────────────────────

const templates = {

  order_created: ({ orderNumber, totalAmount, items = [], shippingAddress }) => wrapTemplate(`
    <h2 style="margin:0 0 8px;color:#1e293b;font-size:22px;font-weight:700;">✅ Order Confirmed!</h2>
    <p style="margin:0 0 24px;color:#64748b;font-size:15px;">Thank you for shopping with EShop. Your order has been placed successfully.</p>
    
    <div style="background:#f0f9ff;border:1px solid #bae6fd;border-radius:12px;padding:20px;margin-bottom:24px;">
      <p style="margin:0 0 4px;color:#0369a1;font-size:13px;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;">Order Number</p>
      <p style="margin:0;color:#0c4a6e;font-size:20px;font-weight:800;">${orderNumber}</p>
    </div>

    ${items.length > 0 ? `
    <h3 style="margin:0 0 12px;color:#1e293b;font-size:15px;font-weight:600;">Items Ordered</h3>
    <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:20px;">
      ${items.map(item => `
      <tr>
        <td style="padding:8px 0;border-bottom:1px solid #f1f5f9;color:#334155;font-size:14px;">${item.name || item.productId}</td>
        <td style="padding:8px 0;border-bottom:1px solid #f1f5f9;color:#64748b;font-size:14px;text-align:center;">×${item.quantity}</td>
        <td style="padding:8px 0;border-bottom:1px solid #f1f5f9;color:#1e293b;font-size:14px;text-align:right;font-weight:600;">₹${(item.price * item.quantity).toFixed(2)}</td>
      </tr>`).join('')}
    </table>` : ''}

    <div style="background:#f8fafc;border-radius:8px;padding:16px;margin-bottom:24px;">
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <span style="color:#64748b;font-size:14px;">Total Amount</span>
        <span style="color:#2563eb;font-size:20px;font-weight:800;">₹${Number(totalAmount).toFixed(2)}</span>
      </div>
    </div>

    ${shippingAddress ? `
    <div style="border:1px solid #e2e8f0;border-radius:8px;padding:16px;">
      <p style="margin:0 0 6px;color:#64748b;font-size:12px;font-weight:600;text-transform:uppercase;">Delivering To</p>
      <p style="margin:0;color:#334155;font-size:14px;">${shippingAddress.street || ''} ${shippingAddress.city || ''} ${shippingAddress.state || ''} ${shippingAddress.pincode || ''}</p>
    </div>` : ''}

    <p style="margin:24px 0 0;color:#64748b;font-size:14px;">We'll send you another email when your order ships. 📦</p>
  `),

  payment_success: ({ orderNumber, amount, paymentId }) => wrapTemplate(`
    <h2 style="margin:0 0 8px;color:#1e293b;font-size:22px;font-weight:700;">💳 Payment Successful!</h2>
    <p style="margin:0 0 24px;color:#64748b;font-size:15px;">Your payment has been processed successfully.</p>
    
    <div style="background:#f0fdf4;border:1px solid #86efac;border-radius:12px;padding:20px;margin-bottom:24px;">
      <div style="margin-bottom:12px;">
        <p style="margin:0 0 2px;color:#166534;font-size:12px;font-weight:600;text-transform:uppercase;">Order Number</p>
        <p style="margin:0;color:#14532d;font-size:16px;font-weight:700;">${orderNumber}</p>
      </div>
      <div style="margin-bottom:12px;">
        <p style="margin:0 0 2px;color:#166534;font-size:12px;font-weight:600;text-transform:uppercase;">Amount Paid</p>
        <p style="margin:0;color:#14532d;font-size:22px;font-weight:800;">₹${Number(amount).toFixed(2)}</p>
      </div>
      ${paymentId ? `<div>
        <p style="margin:0 0 2px;color:#166534;font-size:12px;font-weight:600;text-transform:uppercase;">Transaction ID</p>
        <p style="margin:0;color:#166534;font-size:12px;font-family:monospace;">${paymentId}</p>
      </div>` : ''}
    </div>
    <p style="margin:0;color:#64748b;font-size:14px;">Your order is now confirmed and will be processed shortly. 🎉</p>
  `),

  delivery_update: ({ orderNumber, status, trackingNumber, estimatedDelivery }) => {
    const statusConfig = {
      processing: { emoji: '⚙️', color: '#f59e0b', bg: '#fffbeb', border: '#fcd34d', text: 'Being Processed' },
      shipped: { emoji: '🚚', color: '#2563eb', bg: '#eff6ff', border: '#93c5fd', text: 'Out for Delivery' },
      delivered: { emoji: '✅', color: '#16a34a', bg: '#f0fdf4', border: '#86efac', text: 'Delivered!' },
      cancelled: { emoji: '❌', color: '#dc2626', bg: '#fef2f2', border: '#fca5a5', text: 'Cancelled' },
    };
    const cfg = statusConfig[status] || statusConfig.processing;
    return wrapTemplate(`
      <h2 style="margin:0 0 8px;color:#1e293b;font-size:22px;font-weight:700;">${cfg.emoji} Order Update</h2>
      <p style="margin:0 0 24px;color:#64748b;font-size:15px;">Here's the latest status of your order.</p>
      
      <div style="background:${cfg.bg};border:1px solid ${cfg.border};border-radius:12px;padding:20px;margin-bottom:24px;">
        <p style="margin:0 0 4px;color:${cfg.color};font-size:13px;font-weight:600;text-transform:uppercase;">Status</p>
        <p style="margin:0;color:${cfg.color};font-size:20px;font-weight:800;">${cfg.text}</p>
      </div>

      <table width="100%" cellpadding="0" cellspacing="0">
        <tr>
          <td style="padding:8px 0;color:#64748b;font-size:14px;">Order Number</td>
          <td style="padding:8px 0;color:#1e293b;font-size:14px;font-weight:600;text-align:right;">${orderNumber}</td>
        </tr>
        ${trackingNumber ? `<tr>
          <td style="padding:8px 0;color:#64748b;font-size:14px;">Tracking ID</td>
          <td style="padding:8px 0;color:#1e293b;font-size:14px;font-weight:600;text-align:right;font-family:monospace;">${trackingNumber}</td>
        </tr>` : ''}
        ${estimatedDelivery ? `<tr>
          <td style="padding:8px 0;color:#64748b;font-size:14px;">Estimated Delivery</td>
          <td style="padding:8px 0;color:#1e293b;font-size:14px;font-weight:600;text-align:right;">${estimatedDelivery}</td>
        </tr>` : ''}
      </table>
    `);
  },

  otp: ({ otp, purpose = 'verification', expiresMinutes = 5 }) => wrapTemplate(`
    <h2 style="margin:0 0 8px;color:#1e293b;font-size:22px;font-weight:700;">🔐 Your OTP Code</h2>
    <p style="margin:0 0 24px;color:#64748b;font-size:15px;">Use this code for your ${purpose}. It expires in <strong>${expiresMinutes} minutes</strong>.</p>
    
    <div style="text-align:center;margin:32px 0;">
      <div style="display:inline-block;background:linear-gradient(135deg,#2563eb,#7c3aed);border-radius:16px;padding:24px 40px;">
        <p style="margin:0 0 4px;color:rgba(255,255,255,0.7);font-size:13px;font-weight:500;letter-spacing:2px;text-transform:uppercase;">Your OTP</p>
        <p style="margin:0;color:#ffffff;font-size:42px;font-weight:900;letter-spacing:12px;font-family:monospace;">${otp}</p>
      </div>
    </div>
    
    <div style="background:#fef2f2;border:1px solid #fca5a5;border-radius:8px;padding:14px;margin-top:24px;">
      <p style="margin:0;color:#991b1b;font-size:13px;">⚠️ Never share this OTP with anyone. EShop will never ask for your OTP.</p>
    </div>
  `),

  offer: ({ title, description, couponCode, validUntil, discount }) => wrapTemplate(`
    <div style="text-align:center;margin-bottom:32px;">
      <div style="background:linear-gradient(135deg,#f59e0b,#ef4444);border-radius:16px;padding:32px;color:white;">
        <p style="margin:0 0 8px;font-size:14px;font-weight:600;text-transform:uppercase;letter-spacing:2px;opacity:0.9;">Special Offer</p>
        <h2 style="margin:0 0 8px;font-size:32px;font-weight:900;">${discount || ''}</h2>
        <h3 style="margin:0;font-size:18px;font-weight:600;opacity:0.9;">${title}</h3>
      </div>
    </div>
    
    <p style="color:#64748b;font-size:15px;text-align:center;margin:0 0 24px;">${description}</p>
    
    ${couponCode ? `
    <div style="text-align:center;margin:24px 0;">
      <p style="margin:0 0 8px;color:#64748b;font-size:13px;">Use coupon code:</p>
      <div style="display:inline-block;border:2px dashed #2563eb;border-radius:8px;padding:12px 24px;">
        <p style="margin:0;color:#2563eb;font-size:22px;font-weight:800;font-family:monospace;letter-spacing:3px;">${couponCode}</p>
      </div>
    </div>` : ''}
    
    ${validUntil ? `<p style="text-align:center;margin:16px 0 0;color:#94a3b8;font-size:12px;">Valid until: ${validUntil}</p>` : ''}
    
    <div style="text-align:center;margin:28px 0;">
      <a href="http://localhost:5173/products" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;padding:14px 32px;border-radius:12px;font-size:15px;font-weight:700;">Shop Now →</a>
    </div>
  `),
};

// ── Core Send Function ────────────────────────────────────────────────────────

/**
 * Send an email notification.
 * In development (or when SMTP is not configured), logs to console.
 */
const sendEmail = async ({ to, subject, templateName, templateData = {}, html }) => {
  const isDevMode = process.env.NODE_ENV !== 'production' ||
    !process.env.SMTP_USER ||
    process.env.SMTP_USER.includes('your_email');

  // Build HTML from template or raw html
  const emailHtml = html || (templates[templateName] ? templates[templateName](templateData) : wrapTemplate(`<p>${subject}</p>`));

  if (isDevMode) {
    console.log('\n====== [NotificationService] 📧 EMAIL SIMULATION ======');
    console.log(`TO:       ${to}`);
    console.log(`SUBJECT:  ${subject}`);
    console.log(`TEMPLATE: ${templateName || 'raw'}`);
    console.log('=======================================================\n');
    return { simulated: true, messageId: `sim-email-${Date.now()}` };
  }

  const mailOptions = {
    from: FROM,
    to,
    subject,
    html: emailHtml,
  };

  const info = await transporter.sendMail(mailOptions);
  console.log(`[NotificationService] Email sent: ${info.messageId}`);
  return info;
};

module.exports = { sendEmail, templates };
