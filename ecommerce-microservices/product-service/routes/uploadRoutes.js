const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { authenticate, authorizeSellerOrAdmin } = require('../middlewares/auth');

const imageService = require('../services/imageService');

const router = express.Router();

// Memory storage to process files in memory first
const storage = multer.memoryStorage();

// File filter (images only)
const fileFilter = (req, file, cb) => {
  if (file.mimetype.startsWith('image/')) {
    cb(null, true);
  } else {
    cb(new Error('Only image files are allowed!'), false);
  }
};

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
  fileFilter,
});

// POST /api/uploads
router.post('/', authenticate, authorizeSellerOrAdmin, upload.single('image'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Please upload an image file' });
    }
    
    // Read the product name from body name, productName, or fall back to the uploaded file name
    const productName = req.body.name || req.body.productName || path.parse(req.file.originalname).name;
    
    console.log(`[UploadRoute] Request to upload product image for name: "${productName}"`);
    
    // Get deterministic image URL (reusing existing if possible)
    const fileUrl = await imageService.getOrCreateProductImage(productName, req.file);
    
    res.status(200).json({
      success: true,
      message: 'Image processed successfully',
      data: {
        url: fileUrl,
      },
    });
  } catch (error) {
    console.error('[UploadRoute] Error processing upload:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
