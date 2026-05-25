const admin = require('firebase-admin');
const fs = require('fs');
const path = require('path');

let firebaseApp;

try {
  const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;
  
  if (serviceAccountPath) {
    const resolvedPath = path.isAbsolute(serviceAccountPath)
      ? serviceAccountPath
      : path.resolve(__dirname, '..', serviceAccountPath);

    if (fs.existsSync(resolvedPath)) {
      const serviceAccount = require(resolvedPath);
      firebaseApp = admin.initializeApp({
        credential: admin.credential.cert(serviceAccount)
      });
      console.log('[FirebaseAdmin] Successfully initialized using Service Account JSON file.');
    } else {
      console.warn(`[FirebaseAdmin] Service Account file not found at: ${resolvedPath}. Falling back to env variables.`);
    }
  }

  // Fallback to env variables if not initialized yet
  if (!firebaseApp) {
    const projectId = process.env.FIREBASE_PROJECT_ID;
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
    const privateKey = process.env.FIREBASE_PRIVATE_KEY;

    if (projectId && clientEmail && privateKey) {
      firebaseApp = admin.initializeApp({
        credential: admin.credential.cert({
          projectId,
          clientEmail,
          // Replace escaped newlines with actual newlines
          privateKey: privateKey.replace(/\\n/g, '\n')
        })
      });
      console.log('[FirebaseAdmin] Successfully initialized using environment variables.');
    } else {
      console.warn('[FirebaseAdmin] Missing Firebase Admin config variables. ID Token verification might fail.');
    }
  }
} catch (error) {
  console.error('[FirebaseAdmin] Initialization error:', error.message);
}

module.exports = admin;
