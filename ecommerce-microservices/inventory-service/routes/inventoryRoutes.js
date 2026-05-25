const express = require('express');
const inventoryController = require('../controllers/inventoryController');

const router = express.Router();

// Define inventory APIs
router.get('/:productId', inventoryController.getInventory);
router.post('/reserve', inventoryController.reserveInventory);
router.post('/release', inventoryController.releaseInventory);
router.post('/deduct', inventoryController.deductInventory);

module.exports = router;
