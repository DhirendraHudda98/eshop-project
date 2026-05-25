-- Payment Service Database Schema
-- Run this on your MySQL database (e.g., payment_db)

CREATE TABLE IF NOT EXISTS payments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  payment_id VARCHAR(255) UNIQUE NOT NULL, -- Unique system Payment ID
  order_id VARCHAR(255) UNIQUE NOT NULL, -- Associated Order ID
  user_id VARCHAR(255) NOT NULL,
  amount DECIMAL(10, 2) NOT NULL,
  currency VARCHAR(10) DEFAULT 'USD',
  status VARCHAR(50) DEFAULT 'PENDING', -- 'PENDING', 'SUCCESS', 'FAILED', 'REFUNDED'
  transaction_id VARCHAR(255) NULL, -- Gateway Transaction ID (Stripe Payment Intent ID)
  stripe_session_id VARCHAR(255) NULL, -- Stripe Checkout Session ID
  failure_reason VARCHAR(255) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Index for speedy order lookups
CREATE INDEX idx_order_id ON payments(order_id);
