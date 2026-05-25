const express = require('express');
const recommendationController = require('../controllers/recommendationController');

const router = express.Router();

// Public & tracked endpoints
router.post('/track', recommendationController.trackInteraction);
router.post('/track-purchase', recommendationController.trackPurchase);

// Recommendation endpoints
router.get('/trending', recommendationController.getTrendingProducts);
router.get('/user', recommendationController.getUserRecommendations);
router.get('/related/:productId', recommendationController.getRelatedAndBundledProducts);

module.exports = router;
