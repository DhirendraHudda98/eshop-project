const { pool } = require('../config/db');

/**
 * Retrieves the stock availability for a given product
 */
const getProductInventory = async (productId) => {
  const [rows] = await pool.query(
    'SELECT product_id, quantity_available, quantity_reserved FROM inventory WHERE product_id = ?',
    [productId]
  );
  
  if (rows.length === 0) {
    const error = new Error(`Product ${productId} not found in inventory.`);
    error.statusCode = 404;
    throw error;
  }
  
  return rows[0];
};

/**
 * Reserves stock for a list of items under checkout
 * Uses a single Transaction and Row-Level Locking (SELECT ... FOR UPDATE) to avoid race conditions.
 * items format: [{ product_id: 'prod_1001', quantity: 2 }]
 */
const reserveStock = async (reservationId, items) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    console.log(`[InventoryService] Starting transaction for reservation: ${reservationId}`);

    for (const item of items) {
      const { product_id, quantity } = item;
      
      if (quantity <= 0) {
        const error = new Error(`Invalid quantity ${quantity} for product ${product_id}`);
        error.statusCode = 400;
        throw error;
      }

      // 1. Lock the inventory row using SELECT ... FOR UPDATE (prevents other transactions from altering it)
      const [rows] = await connection.query(
        'SELECT quantity_available, quantity_reserved FROM inventory WHERE product_id = ? FOR UPDATE',
        [product_id]
      );

      if (rows.length === 0) {
        const error = new Error(`Product ${product_id} is not tracked in inventory.`);
        error.statusCode = 404;
        throw error;
      }

      const { quantity_available, quantity_reserved } = rows[0];

      // 2. Check if sufficient available stock exists
      if (quantity_available < quantity) {
        const error = new Error(
          `Insufficient stock for product ${product_id}. Available: ${quantity_available}, Requested: ${quantity}`
        );
        error.statusCode = 409; // Conflict
        throw error;
      }

      // 3. Update the inventory: decrease available stock, increase reserved stock
      await connection.query(
        'UPDATE inventory SET quantity_available = quantity_available - ?, quantity_reserved = quantity_reserved + ? WHERE product_id = ?',
        [quantity, quantity, product_id]
      );

      // 4. Create a record in inventory_reservations (expires in 15 minutes)
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes
      await connection.query(
        'INSERT INTO inventory_reservations (reservation_id, product_id, quantity, status, expires_at) VALUES (?, ?, ?, ?, ?)',
        [reservationId, product_id, quantity, 'PENDING', expiresAt]
      );
    }

    // Commit transaction if all validations passed
    await connection.commit();
    console.log(`[InventoryService] Transaction committed successfully for reservation: ${reservationId}`);
    return { success: true, message: 'Stock reserved successfully', reservationId };
  } catch (error) {
    // Rollback the entire transaction if any verification fails
    await connection.rollback();
    console.error(`[InventoryService] Transaction rolled back for ${reservationId}. Error: ${error.message}`);
    throw error;
  } finally {
    connection.release();
  }
};

/**
 * Releases reserved stock back to available stock (e.g., when payment fails, order cancelled, or session times out)
 */
const releaseStock = async (reservationId) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    console.log(`[InventoryService] Releasing stock reservation: ${reservationId}`);

    // 1. Fetch pending reservations for this ID
    const [reservations] = await connection.query(
      "SELECT product_id, quantity FROM inventory_reservations WHERE reservation_id = ? AND status = 'PENDING'",
      [reservationId]
    );

    if (reservations.length === 0) {
      const error = new Error(`No pending reservations found for ID: ${reservationId}`);
      error.statusCode = 404;
      throw error;
    }

    for (const res of reservations) {
      const { product_id, quantity } = res;

      // 2. Lock the inventory row
      await connection.query(
        'SELECT quantity_available, quantity_reserved FROM inventory WHERE product_id = ? FOR UPDATE',
        [product_id]
      );

      // 3. Restore the stock (increase available, decrease reserved)
      await connection.query(
        'UPDATE inventory SET quantity_available = quantity_available + ?, quantity_reserved = GREATEST(0, quantity_reserved - ?) WHERE product_id = ?',
        [quantity, quantity, product_id]
      );
    }

    // 4. Mark reservations as RELEASED
    await connection.query(
      "UPDATE inventory_reservations SET status = 'RELEASED' WHERE reservation_id = ? AND status = 'PENDING'",
      [reservationId]
    );

    await connection.commit();
    console.log(`[InventoryService] Stock released successfully for reservation: ${reservationId}`);
    return { success: true, message: 'Stock released successfully', reservationId };
  } catch (error) {
    await connection.rollback();
    console.error(`[InventoryService] Error releasing stock for ${reservationId}. Rolled back. ${error.message}`);
    throw error;
  } finally {
    connection.release();
  }
};

/**
 * Deducts reserved stock permanently (e.g., when payment succeeds and order is finalized)
 */
const deductStock = async (reservationId) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    console.log(`[InventoryService] Deducting stock permanently for reservation: ${reservationId}`);

    // 1. Fetch pending reservations for this ID
    const [reservations] = await connection.query(
      "SELECT product_id, quantity FROM inventory_reservations WHERE reservation_id = ? AND status = 'PENDING'",
      [reservationId]
    );

    if (reservations.length === 0) {
      const error = new Error(`No pending reservations found for ID: ${reservationId}`);
      error.statusCode = 404;
      throw error;
    }

    for (const res of reservations) {
      const { product_id, quantity } = res;

      // 2. Lock the inventory row
      await connection.query(
        'SELECT quantity_available, quantity_reserved FROM inventory WHERE product_id = ? FOR UPDATE',
        [product_id]
      );

      // 3. Deduct stock permanently from the reserved pool (available stock was already reduced during reservation)
      await connection.query(
        'UPDATE inventory SET quantity_reserved = GREATEST(0, quantity_reserved - ?) WHERE product_id = ?',
        [quantity, product_id]
      );
    }

    // 4. Mark reservations as COMPLETED
    await connection.query(
      "UPDATE inventory_reservations SET status = 'COMPLETED' WHERE reservation_id = ? AND status = 'PENDING'",
      [reservationId]
    );

    await connection.commit();
    console.log(`[InventoryService] Stock deducted successfully for reservation: ${reservationId}`);
    return { success: true, message: 'Stock deducted successfully', reservationId };
  } catch (error) {
    await connection.rollback();
    console.error(`[InventoryService] Error deducting stock for ${reservationId}. Rolled back. ${error.message}`);
    throw error;
  } finally {
    connection.release();
  }
};

module.exports = {
  getProductInventory,
  reserveStock,
  releaseStock,
  deductStock,
};
