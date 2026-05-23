const admin = require('firebase-admin');
const logger = require('../utils/logger');

let bucket = null;

const initFirebase = () => {
  if (admin.apps.length > 0) return;

  try {
    admin.initializeApp({
      credential: admin.credential.cert({
        projectId: process.env.FIREBASE_PROJECT_ID,
        privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL
      }),
      storageBucket: `${process.env.FIREBASE_PROJECT_ID}.appspot.com`
    });

    bucket = admin.storage().bucket();
    logger.info('✅ Firebase Storage initialized');
  } catch (err) {
    logger.error('Firebase init failed:', err.message);
  }
};

// Lazy init
const getBucket = () => {
  if (!bucket) initFirebase();
  return bucket;
};

/**
 * Sube un buffer de audio a Firebase Storage
 * @param {Buffer} buffer - Audio file buffer
 * @param {string} path - Path en el bucket (e.g., "users/123/voices/abc.mp3")
 * @param {object} metadata - Metadatos opcionales
 * @returns {string} URL pública del archivo
 */
const uploadAudio = async (buffer, path, metadata = {}) => {
  try {
    const b = getBucket();
    if (!b) throw new Error('Firebase Storage not initialized');

    const file = b.file(path);
    
    await file.save(buffer, {
      metadata: {
        contentType: metadata.contentType || 'audio/mpeg',
        cacheControl: 'public, max-age=31536000',
        metadata: {
          uploadedAt: new Date().toISOString(),
          ...metadata
        }
      },
      resumable: false
    });

    // Hacer público el archivo
    await file.makePublic();

    const publicUrl = `https://storage.googleapis.com/${b.name}/${path}`;
    return publicUrl;
  } catch (err) {
    logger.error('Upload audio failed:', err.message);
    throw new Error('Failed to upload audio');
  }
};

/**
 * Genera signed URL temporal (para audios privados)
 */
const getSignedUrl = async (path, expiresInMinutes = 60) => {
  try {
    const b = getBucket();
    if (!b) throw new Error('Firebase Storage not initialized');

    const [url] = await b.file(path).getSignedUrl({
      action: 'read',
      expires: Date.now() + expiresInMinutes * 60 * 1000
    });

    return url;
  } catch (err) {
    logger.error('Get signed URL failed:', err.message);
    throw new Error('Failed to generate signed URL');
  }
};

/**
 * Elimina un archivo
 */
const deleteFile = async (path) => {
  try {
    const b = getBucket();
    if (!b) return false;

    await b.file(path).delete();
    return true;
  } catch (err) {
    logger.warn('Delete file failed:', err.message);
    return false;
  }
};

/**
 * Verifica si un archivo existe
 */
const fileExists = async (path) => {
  try {
    const b = getBucket();
    if (!b) return false;
    const [exists] = await b.file(path).exists();
    return exists;
  } catch (err) {
    return false;
  }
};

/**
 * Genera path único para una voz de usuario
 */
const generateVoicePath = (userId, voiceId, type = 'training') => {
  const timestamp = Date.now();
  return `users/${userId}/voices/${voiceId}/${type}_${timestamp}.mp3`;
};

/**
 * Genera path único para TTS generado
 */
const generateTtsPath = (userId, ttsLogId) => {
  return `users/${userId}/tts/${ttsLogId}.mp3`;
};

module.exports = {
  initFirebase,
  uploadAudio,
  getSignedUrl,
  deleteFile,
  fileExists,
  generateVoicePath,
  generateTtsPath
};
