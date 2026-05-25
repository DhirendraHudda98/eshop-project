const inventoryService = require('../services/inventoryService');

/**
 * GET /inventory/:productId
 */
const getInventory = async (req, res, next) => {
  try {
    const { productId } = req.params;
    if (!productId) {
      return res.status(400).json({ success: false, message: 'product_id parameter is required' });
    }
    
    const stock = await inventoryService.getProductInventory(productId);
    res.status(200).json({
      success: true,
      message: 'Inventory retrieved successfully',
      data: stock,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /inventory/reserve
 */
const reserveInventory = async (req, res, next) => {
  try {
    const { reservationId, items } = req.body;
    
    if (!reservationId) {
      return res.status(400).json({ success: false, message: 'reservationId is required' });
    }
    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, message: 'items array must be provided and not empty' });
    }

    const result = await inventoryService.reserveStock(reservationId, items);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

/**
 * POST /inventory/release
 */
const releaseInventory = async (req, res, next) => {
  try {
    const { reservationId } = req.body;
    
    if (!reservationId) {
      return res.status(400).json({ success: false, message: 'reservationId is required' });
    }

    const result = await inventoryService.releaseStock(reservationId);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

/**
 * POST /inventory/deduct
 */
const deductInventory = async (req, res, next) => {
  try {
    const { reservationId } = req.body;
    
    if (!reservationId) {
      return res.status(400).json({ success: false, message: 'reservationId is required' });
    }

    const result = await inventoryService.deductStock(reservationId);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getInventory,
  reserveInventory,
  releaseInventory,
  deductInventory,
};
