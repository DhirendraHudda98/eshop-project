/*
  # Create payments and notifications tables

  1. New Tables
    - `payments`
      - `id` (uuid, primary key)
      - `payment_id` (text, unique, auto-generated)
      - `order_id` (uuid, references orders)
      - `user_id` (uuid, references profiles)
      - `amount` (numeric, >= 0)
      - `currency` (text, default 'USD')
      - `method` (text, enum)
      - `status` (text, enum, default 'pending')
      - `card_last4` (text, nullable)
      - `card_brand` (text, nullable)
      - `transaction_id` (text, nullable)
      - `failure_reason` (text, nullable)
      - `created_at` (timestamptz)
      - `updated_at` (timestamptz)

    - `notifications`
      - `id` (uuid, primary key)
      - `user_id` (uuid, references profiles)
      - `type` (text, enum)
      - `title` (text)
      - `message` (text)
      - `email` (text, nullable)
      - `is_read` (boolean, default false)
      - `metadata` (jsonb, nullable)
      - `email_sent` (boolean, default false)
      - `email_error` (text, nullable)
      - `created_at` (timestamptz)

  2. Security
    - Enable RLS on both tables
    - Users can only access their own payments/notifications
    - Admins can access all payments

  3. Notes
    1. Payment ID is auto-generated via trigger
    2. Notifications support both in-app and email delivery tracking
*/

-- Payments table
CREATE TABLE IF NOT EXISTS payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id text UNIQUE,
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  amount numeric NOT NULL CHECK (amount >= 0),
  currency text DEFAULT 'USD',
  method text NOT NULL CHECK (method IN ('credit_card', 'debit_card', 'paypal', 'bank_transfer', 'crypto')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'success', 'failed', 'refunded')),
  card_last4 text,
  card_brand text,
  transaction_id text,
  failure_reason text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Notifications table
CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('order_confirmation', 'order_shipped', 'order_delivered', 'payment_success', 'payment_failed', 'general')),
  title text NOT NULL,
  message text NOT NULL,
  email text,
  is_read boolean DEFAULT false,
  metadata jsonb DEFAULT '{}',
  email_sent boolean DEFAULT false,
  email_error text,
  created_at timestamptz DEFAULT now()
);

-- Enable RLS
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

-- Payments: users can read own payments
CREATE POLICY "Users can read own payments"
  ON payments FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- Payments: admins can read all payments
CREATE POLICY "Admins can read all payments"
  ON payments FOR SELECT
  TO authenticated
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));

-- Payments: users can create own payments
CREATE POLICY "Users can create own payments"
  ON payments FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- Payments: users can update own payments (for status changes)
CREATE POLICY "Users can update own payments"
  ON payments FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Notifications: users can read own notifications
CREATE POLICY "Users can read own notifications"
  ON notifications FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- Notifications: users can create own notifications
CREATE POLICY "Users can create own notifications"
  ON notifications FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- Notifications: users can update own notifications (mark as read)
CREATE POLICY "Users can update own notifications"
  ON notifications FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Auto-generate payment ID
CREATE OR REPLACE FUNCTION generate_payment_id()
RETURNS trigger AS $$
BEGIN
  IF NEW.payment_id IS NULL THEN
    NEW.payment_id := 'PAY-' || upper(substring(gen_random_uuid()::text, 1, 8));
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER payments_payment_id
  BEFORE INSERT ON payments
  FOR EACH ROW EXECUTE FUNCTION generate_payment_id();

-- Indexes
CREATE INDEX IF NOT EXISTS idx_payments_user_id ON payments(user_id);
CREATE INDEX IF NOT EXISTS idx_payments_order_id ON payments(order_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_is_read ON notifications(is_read);

CREATE TRIGGER payments_updated_at
  BEFORE UPDATE ON payments
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
