const rateLimit = require('express-rate-limit');
const { RATE_LIMITS } = require('../config/constants');

const createLimiter = (options) => {
  return rateLimit({
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => req.userId || req.ip,
    handler: (req, res) => {
      res.status(429).json({
        success: false,
        error: {
          message: options.message || 'Too many requests',
          code: 'RATE_LIMIT',
          retryAfter: Math.ceil(options.windowMs / 1000)
        }
      });
    },
    ...options
  });
};

const authLimiter = createLimiter({
  windowMs: RATE_LIMITS.AUTH.windowMs,
  max: RATE_LIMITS.AUTH.max,
  message: 'Too many auth attempts. Please try again later.'
});

const ttsLimiter = createLimiter({
  windowMs: RATE_LIMITS.TTS.windowMs,
  max: RATE_LIMITS.TTS.max,
  message: 'TTS rate limit exceeded. Upgrade for higher limits.',
  skip: (req) => req.user?.plan !== 'free'  // Pro users sin límite
});

const voiceCreateLimiter = createLimiter({
  windowMs: RATE_LIMITS.VOICE_CREATE.windowMs,
  max: RATE_LIMITS.VOICE_CREATE.max,
  message: 'Voice creation limit reached. Try again in an hour.'
});

const defaultLimiter = createLimiter({
  windowMs: RATE_LIMITS.DEFAULT.windowMs,
  max: RATE_LIMITS.DEFAULT.max
});

module.exports = {
  authLimiter,
  ttsLimiter,
  voiceCreateLimiter,
  defaultLimiter
};
