-- Inventory Service Database Schema
-- Run this on your MySQL database (e.g., inventory_db)

CREATE TABLE IF NOT EXISTS inventory (
  id INT AUTO_INCREMENT PRIMARY KEY,
  product_id VARCHAR(255) UNIQUE NOT NULL,
  quantity_available INT NOT NULL DEFAULT 0,
  quantity_reserved INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS inventory_reservations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  reservation_id VARCHAR(255) UNIQUE NOT NULL,
  product_id VARCHAR(255) NOT NULL,
  quantity INT NOT NULL,
  status VARCHAR(50) DEFAULT 'PENDING', -- 'PENDING', 'COMPLETED', 'RELEASED'
  expires_at TIMESTAMP NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (product_id) REFERENCES inventory(product_id) ON DELETE CASCADE
);

-- Index for expiring reservations
CREATE INDEX idx_expires_at ON inventory_reservations(expires_at);

-- Seed some initial data for testing
INSERT IGNORE INTO inventory (product_id, quantity_available, quantity_reserved) VALUES 
('prod_1001', 50, 0),
('prod_1002', 150, 0),
('prod_1003', 10, 0),
('prod_1004', 0, 0);
