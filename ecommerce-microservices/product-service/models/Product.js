const mongoose = require('mongoose');

const reviewSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true },
    userName: { type: String, required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, trim: true },
  },
  { timestamps: true }
);

const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Product name is required'],
      trim: true,
      maxlength: [200, 'Name cannot exceed 200 characters'],
    },
    description: {
      type: String,
      required: [true, 'Product description is required'],
      trim: true,
    },
    price: {
      type: Number,
      required: [true, 'Price is required'],
      min: [0, 'Price cannot be negative'],
    },
    discountPrice: {
      type: Number,
      default: 0,
    },
    category: {
      type: String,
      required: [true, 'Category is required'],
      enum: ['electronics', 'clothing', 'books', 'home', 'sports', 'beauty', 'food', 'other'],
      lowercase: true,
    },
    brand: {
      type: String,
      trim: true,
    },
    stock: {
      type: Number,
      required: [true, 'Stock is required'],
      min: [0, 'Stock cannot be negative'],
      default: 0,
    },
    images: [
      {
        url: { type: String, required: true },
        alt: { type: String, default: '' },
      },
    ],
    sku: {
      type: String,
      unique: true,
      trim: true,
    },
    ratings: {
      average: { type: Number, default: 0, min: 0, max: 5 },
      count: { type: Number, default: 0 },
    },
    reviews: [reviewSchema],
    isActive: { type: Boolean, default: true },
    isFeatured: { type: Boolean, default: false },
    tags: [String],
    createdBy: { type: String }, // admin user ID
  },
  { timestamps: true }
);

// Index for search performance
productSchema.index({ name: 'text', description: 'text', tags: 'text' });
productSchema.index({ category: 1 });
productSchema.index({ price: 1 });
productSchema.index({ isActive: 1 });

// Virtual for effective price
productSchema.virtual('effectivePrice').get(function () {
  return this.discountPrice > 0 ? this.discountPrice : this.price;
});

// Deterministic ID conversion helper (MongoDB ObjectId 24-char hex -> valid Supabase UUID)
function mongoIdToUuid(mongoId) {
  if (!mongoId) return mongoId;
  const idStr = mongoId.toString();
  if (idStr.length !== 24) return idStr;
  const p1 = idStr.substring(0, 8);
  const p2 = idStr.substring(8, 12);
  const p3 = idStr.substring(12, 16);
  const p4 = idStr.substring(16, 20);
  const p5 = idStr.substring(20, 24) + '00000000';
  return `${p1}-${p2}-${p3}-${p4}-${p5}`;
}

// Map schema properties automatically for frontend compatibility with snake_case and UUIDs
const serializeTransform = (doc, ret) => {
  ret.id = mongoIdToUuid(ret._id);
  ret.discount_price = ret.discountPrice || 0;
  ret.is_featured = !!ret.isFeatured;
  ret.ratings_average = ret.ratings?.average || 0;
  ret.ratings_count = ret.ratings?.count || 0;
  ret.mrp = ret.price || 0;
  ret.is_active = ret.isActive !== false;
  return ret;
};

productSchema.set('toJSON', {
  virtuals: true,
  transform: serializeTransform
});

productSchema.set('toObject', {
  virtuals: true,
  transform: serializeTransform
});

module.exports = mongoose.model('Product', productSchema);
