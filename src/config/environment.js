const logger = require('../utils/logger');

const required = [
  'MONGODB_URI',
  'JWT_SECRET',
  'JWT_REFRESH_SECRET',
];

const recommended = [
  'KICK_CLIENT_ID',
  'KICK_CLIENT_SECRET',
  'STRIPE_SECRET_KEY',
  'STRIPE_WEBHOOK_SECRET',
  'FISH_AUDIO_API_KEY',
];

const validateEnv = () => {
  const missing = required.filter(key => !process.env[key]);
  
  if (missing.length > 0) {
    logger.error(`❌ Missing required environment variables: ${missing.join(', ')}`);
    logger.error('Copy .env.example to .env and fill in the values');
    process.exit(1);
  }

  // Validar JWT_SECRET tenga al menos 32 caracteres
  if (process.env.JWT_SECRET.length < 32) {
    logger.error('❌ JWT_SECRET must be at least 32 characters long');
    process.exit(1);
  }

  // Advertir sobre las recomendadas
  const missingRecommended = recommended.filter(key => !process.env[key]);
  if (missingRecommended.length > 0) {
    logger.warn(`⚠️  Missing recommended env vars: ${missingRecommended.join(', ')}`);
    logger.warn('Some features may not work properly');
  }

  logger.info('✅ Environment variables validated');
};

module.exports = { validateEnv };
