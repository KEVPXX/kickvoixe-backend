const { body, param, query, validationResult } = require('express-validator');
const { ValidationError } = require('../utils/helpers');

/**
 * Middleware que ejecuta validations y retorna errores
 */
const validate = (validations) => {
  return async (req, res, next) => {
    await Promise.all(validations.map(v => v.run(req)));

    const errors = validationResult(req);
    if (errors.isEmpty()) return next();

    const formattedErrors = errors.array().map(err => ({
      field: err.path,
      message: err.msg,
      value: err.value
    }));

    return next(new ValidationError('Validation failed', formattedErrors));
  };
};

// ========== AUTH VALIDATIONS ==========
const validateSignup = validate([
  body('email')
    .isEmail().withMessage('Invalid email format')
    .normalizeEmail(),
  body('username')
    .isLength({ min: 3, max: 30 }).withMessage('Username must be 3-30 characters')
    .matches(/^[a-zA-Z0-9_]+$/).withMessage('Username can only contain letters, numbers, and underscores'),
  body('password')
    .isLength({ min: 8 }).withMessage('Password must be at least 8 characters')
    .matches(/[A-Z]/).withMessage('Password must contain an uppercase letter')
    .matches(/[a-z]/).withMessage('Password must contain a lowercase letter')
    .matches(/[0-9]/).withMessage('Password must contain a number')
]);

const validateLogin = validate([
  body('email').isEmail().withMessage('Invalid email format').normalizeEmail(),
  body('password').notEmpty().withMessage('Password is required')
]);

const validatePasswordReset = validate([
  body('email').isEmail().normalizeEmail(),
]);

// ========== USER VALIDATIONS ==========
const validateProfileUpdate = validate([
  body('displayName').optional().isLength({ max: 50 }).trim(),
  body('bio').optional().isLength({ max: 200 }).trim(),
  body('avatar').optional().isURL()
]);

// ========== VOICE VALIDATIONS ==========
const validateVoiceCreate = validate([
  body('name')
    .notEmpty().withMessage('Name is required')
    .isLength({ max: 50 }).withMessage('Name must be less than 50 characters')
    .trim(),
  body('description').optional().isLength({ max: 500 }).trim(),
  body('language').optional().isIn(['es', 'en', 'pt', 'fr', 'de', 'it']),
  body('category').optional().isIn(['clone', 'custom', 'community']),
  body('tags').optional().isArray({ max: 10 }),
  body('isPublic').optional().isBoolean()
]);

const validateVoiceUpdate = validate([
  param('id').isMongoId().withMessage('Invalid voice ID'),
  body('name').optional().isLength({ max: 50 }).trim(),
  body('description').optional().isLength({ max: 500 }).trim(),
  body('isPublic').optional().isBoolean(),
  body('tags').optional().isArray({ max: 10 })
]);

const validateVoiceId = validate([
  param('id').isMongoId().withMessage('Invalid voice ID')
]);

// ========== TTS VALIDATIONS ==========
const validateTtsGenerate = validate([
  body('voiceId').isMongoId().withMessage('Invalid voice ID'),
  body('text')
    .notEmpty().withMessage('Text is required')
    .isLength({ min: 1, max: 1000 }).withMessage('Text must be 1-1000 characters'),
  body('speed').optional().isFloat({ min: 0.5, max: 2.0 }),
  body('pitch').optional().isFloat({ min: -12, max: 12 }),
  body('emotion').optional().isIn(['neutral', 'happy', 'sad', 'angry', 'excited'])
]);

// ========== PAYMENT VALIDATIONS ==========
const validateSubscribe = validate([
  body('planId').isIn(['pro_voices', 'pro_design']).withMessage('Invalid plan'),
  body('paymentMethodId').notEmpty().withMessage('Payment method required')
]);

// ========== PAGINATION ==========
const validatePagination = validate([
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
  query('sort').optional().isIn(['newest', 'oldest', 'popular', 'trending', 'name'])
]);

// ========== SEARCH ==========
const validateSearch = validate([
  query('q').optional().isLength({ min: 1, max: 100 }).trim(),
  query('category').optional().isIn(['clone', 'custom', 'community']),
  query('language').optional().isIn(['es', 'en', 'pt', 'fr', 'de', 'it'])
]);

module.exports = {
  validate,
  validateSignup,
  validateLogin,
  validatePasswordReset,
  validateProfileUpdate,
  validateVoiceCreate,
  validateVoiceUpdate,
  validateVoiceId,
  validateTtsGenerate,
  validateSubscribe,
  validatePagination,
  validateSearch
};
