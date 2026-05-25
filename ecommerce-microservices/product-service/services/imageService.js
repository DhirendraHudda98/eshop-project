const fs = require('fs');
const path = require('path');
const Product = require('../models/Product');

// Custom regex escape utility
function escapeRegex(string) {
  return string.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
}

// Custom clean slugify utility to create beautiful, consistent file names
function slugify(text) {
  return text
    .toString()
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')           // Replace spaces with -
    .replace(/[^\w\-]+/g, '')       // Remove all non-word chars
    .replace(/\-\-+/g, '-')         // Replace multiple - with single -
    .replace(/^-+/, '')             // Trim - from start of text
    .replace(/-+$/, '');            // Trim - from end of text
}

/**
 * Normalizes a product name for consistent comparisons
 */
function normalizeProductName(name) {
  if (!name) return '';
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * Helper function to check if Supabase is properly configured
 */
function isSupabaseConfigured() {
  return (
    process.env.SUPABASE_URL &&
    process.env.SUPABASE_KEY &&
    !process.env.SUPABASE_URL.includes('your_') &&
    !process.env.SUPABASE_KEY.includes('your_')
  );
}

/**
 * Helper function to check if AWS S3 is properly configured
 */
function isS3Configured() {
  return (
    process.env.AWS_ACCESS_KEY_ID &&
    process.env.AWS_SECRET_ACCESS_KEY &&
    process.env.S3_BUCKET_NAME &&
    !process.env.AWS_ACCESS_KEY_ID.includes('your_') &&
    !process.env.AWS_SECRET_ACCESS_KEY.includes('your_')
  );
}

/**
 * Core image processing utility: Checks if an image for this product name already exists,
 * reusing it if found, or uploading deterministically to Supabase/S3/Local storage.
 * 
 * @param {string} productName - The name of the product
 * @param {object} file - Multer memory storage file object (buffer, originalname, mimetype)
 * @returns {Promise<string>} Public URL of the image
 */
const getOrCreateProductImage = async (productName, file) => {
  if (!productName) {
    throw new Error('Product name is required for image processing');
  }

  const normalizedName = normalizeProductName(productName);
  console.log(`[ImageService] Processing image request for: "${productName}" (Normalized: "${normalizedName}")`);

  // ==========================================
  // RULE 1: Database Reuse Check (Case-insensitive)
  // ==========================================
  const existingProduct = await Product.findOne({
    name: { $regex: new RegExp(`^${escapeRegex(normalizedName)}$`, 'i') },
    isActive: true
  });

  if (existingProduct && existingProduct.images && existingProduct.images.length > 0 && existingProduct.images[0].url) {
    const existingUrl = existingProduct.images[0].url;
    console.log(`[ImageService] [REUSE] Reusing existing image. Found matching product in DB: "${existingProduct.name}". URL: ${existingUrl}`);
    return existingUrl;
  }

  // ==========================================
  // RULE 2: Deterministic Naming & Upload
  // ==========================================
  const slug = slugify(normalizedName) || 'product';
  const ext = (path.extname(file.originalname) || '.jpg').toLowerCase();
  const filename = `product-${slug}${ext}`;
  console.log(`[ImageService] Generated deterministic filename: "${filename}"`);

  // --- Option A: Supabase Storage ---
  if (isSupabaseConfigured()) {
    try {
      console.log(`[ImageService] Connecting to Supabase Storage...`);
      const { createClient } = require('@supabase/supabase-js');
      const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY);
      const bucket = process.env.SUPABASE_BUCKET_NAME || 'product-images';

      // Check if file already exists in bucket
      console.log(`[ImageService] Checking bucket "${bucket}" for existing file "${filename}"...`);
      const { data: fileList, error: listError } = await supabase.storage.from(bucket).list('products', {
        search: filename
      });

      if (listError) {
        console.warn(`[ImageService] Supabase list warning: ${listError.message}. Proceeding to upload...`);
      }

      const fileExists = fileList && fileList.some(item => item.name === filename);

      if (fileExists) {
        const { data: { publicUrl } } = supabase.storage.from(bucket).getPublicUrl(`products/${filename}`);
        console.log(`[ImageService] [REUSE] File already exists in Supabase Storage. Reusing URL: ${publicUrl}`);
        return publicUrl;
      }

      // File does not exist, upload it
      console.log(`[ImageService] [UPLOAD] Uploading new image to Supabase Storage: products/${filename}...`);
      const { error: uploadError } = await supabase.storage.from(bucket).upload(`products/${filename}`, file.buffer, {
        contentType: file.mimetype,
        upsert: true
      });

      if (uploadError) {
        throw uploadError;
      }

      const { data: { publicUrl } } = supabase.storage.from(bucket).getPublicUrl(`products/${filename}`);
      console.log(`[ImageService] Successfully uploaded. Public URL: ${publicUrl}`);
      return publicUrl;

    } catch (err) {
      console.error(`[ImageService] Supabase Storage error: ${err.message}. Falling back to S3/Local...`);
    }
  }

  // --- Option B: AWS S3 Storage ---
  if (isS3Configured()) {
    try {
      console.log(`[ImageService] Connecting to AWS S3...`);
      const AWS = require('aws-sdk');
      const s3 = new AWS.S3({
        accessKeyId: process.env.AWS_ACCESS_KEY_ID,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
        region: process.env.AWS_REGION || 'us-east-1',
      });
      const bucket = process.env.S3_BUCKET_NAME;

      // Check if file already exists in S3
      console.log(`[ImageService] Checking S3 bucket "${bucket}" for existing file "products/${filename}"...`);
      try {
        await s3.headObject({ Bucket: bucket, Key: `products/${filename}` }).promise();
        const s3Url = `https://${bucket}.s3.amazonaws.com/products/${filename}`;
        console.log(`[ImageService] [REUSE] File already exists in S3. Reusing URL: ${s3Url}`);
        return s3Url;
      } catch (headErr) {
        if (headErr.code !== 'NotFound') {
          throw headErr;
        }
        // Not found, proceed to upload
      }

      console.log(`[ImageService] [UPLOAD] Uploading new image to S3: products/${filename}...`);
      await s3.upload({
        Bucket: bucket,
        Key: `products/${filename}`,
        Body: file.buffer,
        ContentType: file.mimetype,
        ACL: 'public-read'
      }).promise();

      const s3Url = `https://${bucket}.s3.amazonaws.com/products/${filename}`;
      console.log(`[ImageService] Successfully uploaded to S3. Public URL: ${s3Url}`);
      return s3Url;

    } catch (err) {
      console.error(`[ImageService] AWS S3 Storage error: ${err.message}. Falling back to Local...`);
    }
  }

  // --- Option C: Local Disk Fallback (Default Development) ---
  console.log(`[ImageService] Using local disk storage fallback...`);
  const uploadDir = path.join(__dirname, '../uploads');
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }

  const localPath = path.join(uploadDir, filename);
  const localUrl = `/uploads/${filename}`;

  if (fs.existsSync(localPath)) {
    console.log(`[ImageService] [REUSE] Local image file already exists: ${filename}. Reusing local URL: ${localUrl}`);
    return localUrl;
  }

  console.log(`[ImageService] [UPLOAD] Writing new local image file: ${localPath}...`);
  fs.writeFileSync(localPath, file.buffer);
  console.log(`[ImageService] Successfully saved locally. URL: ${localUrl}`);
  return localUrl;
};

module.exports = {
  getOrCreateProductImage,
  normalizeProductName,
  slugify,
  escapeRegex
};
