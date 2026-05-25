const mongoose = require('mongoose');

const interactionSchema = new mongoose.Schema({
  userId: { type: String, index: true }, // Optional for guests
  guestId: { type: String, index: true }, // Optional guest fallback
  productId: { type: String, required: true, index: true },
  eventType: { 
    type: String, 
    enum: ['view', 'click', 'purchase'], 
    required: true 
  },
  timestamp: { type: Date, default: Date.now, expires: '90d' } // Automatically clean up interactions after 90 days
});

// Compound index for collaborative filtering and co-occurrence analysis
interactionSchema.index({ userId: 1, productId: 1, eventType: 1 });

module.exports = mongoose.model('Interaction', interactionSchema);
