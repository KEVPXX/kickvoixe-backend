module.exports = {
  PLANS: {
    FREE: 'free',
    PRO_VOICES: 'pro_voices',
    PRO_DESIGN: 'pro_design'
  },

  PLAN_LIMITS: {
    free: {
      voices: 30,
      ttsPerDay: 100,
      ttsPerMonth: 3000,
      maxAudioDuration: 30, // segundos por TTS
      voiceCloning: false,
      customVoices: false,
      priority: 'normal',
      price: 0
    },
    pro_voices: {
      voices: Infinity,
      ttsPerDay: Infinity,
      ttsPerMonth: Infinity,
      maxAudioDuration: 300,
      voiceCloning: true,
      customVoices: true,
      priority: 'high',
      price: 1, // USD/mes
      stripePriceId: 'price_pro_voices_monthly'
    },
    pro_design: {
      voices: Infinity,
      ttsPerDay: Infinity,
      ttsPerMonth: Infinity,
      maxAudioDuration: 300,
      voiceCloning: true,
      customVoices: true,
      priority: 'highest',
      designPanel: true,
      overlayTemplates: 5,
      price: 20, // USD/año
      stripePriceId: 'price_pro_design_yearly'
    }
  },

  JWT: {
    ACCESS_EXPIRY: '7d',
    REFRESH_EXPIRY: '30d',
    ISSUER: 'kickvoixe-api'
  },

  VOICE: {
    STATUS: {
      PENDING: 'pending',
      TRAINING: 'training',
      READY: 'ready',
      FAILED: 'failed'
    },
    CATEGORIES: {
      CLONE: 'clone',
      CUSTOM: 'custom',
      COMMUNITY: 'community'
    },
    EMOTIONS: ['neutral', 'happy', 'sad', 'angry', 'excited'],
    LANGUAGES: ['es', 'en', 'pt', 'fr', 'de', 'it'],
    MAX_AUDIO_SIZE_MB: 25,
    MIN_AUDIO_DURATION: 5,  // segundos
    MAX_AUDIO_DURATION: 300 // segundos
  },

  TTS: {
    MAX_TEXT_LENGTH: 1000,
    MIN_TEXT_LENGTH: 1,
    DEFAULT_SPEED: 1.0,
    DEFAULT_PITCH: 0,
    SPEED_RANGE: { min: 0.5, max: 2.0 },
    PITCH_RANGE: { min: -12, max: 12 }
  },

  ERRORS: {
    INVALID_CREDENTIALS: 'Invalid credentials',
    USER_EXISTS: 'User already exists',
    USER_NOT_FOUND: 'User not found',
    VOICE_NOT_FOUND: 'Voice not found',
    UNAUTHORIZED: 'Unauthorized',
    FORBIDDEN: 'Forbidden',
    PLAN_LIMIT_EXCEEDED: 'Plan limit exceeded',
    INVALID_TOKEN: 'Invalid or expired token',
    VALIDATION_ERROR: 'Validation error',
    SERVER_ERROR: 'Internal server error'
  },

  HTTP_STATUS: {
    OK: 200,
    CREATED: 201,
    NO_CONTENT: 204,
    BAD_REQUEST: 400,
    UNAUTHORIZED: 401,
    FORBIDDEN: 403,
    NOT_FOUND: 404,
    CONFLICT: 409,
    UNPROCESSABLE: 422,
    TOO_MANY: 429,
    SERVER_ERROR: 500
  },

  RATE_LIMITS: {
    AUTH: { windowMs: 5 * 60 * 1000, max: 10 },      // 10 req / 5min
    TTS: { windowMs: 60 * 1000, max: 30 },           // 30 req / min
    VOICE_CREATE: { windowMs: 60 * 60 * 1000, max: 5 }, // 5 voces / hora
    DEFAULT: { windowMs: 15 * 60 * 1000, max: 100 }
  }
};
