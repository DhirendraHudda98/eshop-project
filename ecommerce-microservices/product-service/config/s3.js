const AWS = require('aws-sdk');

// AWS S3 configuration - ready for production deployment
const s3 = new AWS.S3({
  accessKeyId: process.env.AWS_ACCESS_KEY_ID,
  secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  region: process.env.AWS_REGION || 'us-east-1',
});

/**
 * Upload a file buffer to S3
 * @param {Buffer} fileBuffer - File content
 * @param {string} fileName - Destination filename in S3
 * @param {string} mimeType - MIME type of the file
 */
const uploadToS3 = async (fileBuffer, fileName, mimeType) => {
  const params = {
    Bucket: process.env.S3_BUCKET_NAME,
    Key: `products/${Date.now()}-${fileName}`,
    Body: fileBuffer,
    ContentType: mimeType,
    ACL: 'public-read',
  };

  const result = await s3.upload(params).promise();
  return result.Location; // Returns public URL
};

/**
 * Delete a file from S3
 * @param {string} fileKey - S3 object key to delete
 */
const deleteFromS3 = async (fileKey) => {
  const params = {
    Bucket: process.env.S3_BUCKET_NAME,
    Key: fileKey,
  };
  await s3.deleteObject(params).promise();
};

module.exports = { s3, uploadToS3, deleteFromS3 };
