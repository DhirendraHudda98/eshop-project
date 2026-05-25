-- Add per-item cancellation/refund support to orders

ALTER TABLE order_items
  ADD COLUMN IF NOT EXISTS item_status text NOT NULL DEFAULT 'active' CHECK (item_status IN ('active', 'cancelled', 'refunded')),
  ADD COLUMN IF NOT EXISTS item_status_note text,
  ADD COLUMN IF NOT EXISTS item_status_updated_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_order_items_item_status ON order_items(item_status);

DROP POLICY IF EXISTS "Users can update own order items" ON order_items;
CREATE POLICY "Users can update own order items"
  ON order_items FOR UPDATE
  TO authenticated
  USING (EXISTS (SELECT 1 FROM orders WHERE id = order_id AND user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM orders WHERE id = order_id AND user_id = auth.uid()));
