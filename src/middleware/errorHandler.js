const logger = require('../utils/logger');
const { APIError } = require('../utils/helpers');
const { HTTP_STATUS } = require('../config/constants');

const errorHandler = (err, req, res, next) => {
  // Log error con contexto
  const errorContext = {
    method: req.method,
    url: req.url,
    ip: req.ip,
    userId: req.userId || 'anonymous',
    body: req.method !== 'GET' ? req.body : undefined,
    stack: err.stack
  };

  // Errores operacionales (esperados)
  if (err instanceof APIError) {
    logger.warn({ err: err.message, ...errorContext }, 'API Error');
    return res.status(err.statusCode).json({
      success: false,
      error: {
        message: err.message,
        code: err.code,
        ...(err.details && { details: err.details })
      }
    });
  }

  // Errores de Mongoose
  if (err.name === 'ValidationError') {
    const errors = Object.values(err.errors).map(e => ({
      field: e.path,
      message: e.message,
      value: e.value
    }));
    logger.warn({ errors, ...errorContext }, 'Mongoose validation error');
    return res.status(HTTP_STATUS.UNPROCESSABLE).json({
      success: false,
      error: {
        message: 'Validation failed',
        code: 'VALIDATION_ERROR',
        details: errors
      }
    });
  }

  if (err.name === 'CastError') {
    logger.warn({ err: err.message, ...errorContext }, 'Cast error');
    return res.status(HTTP_STATUS.BAD_REQUEST).json({
      success: false,
      error: {
        message: `Invalid ${err.path}: ${err.value}`,
        code: 'INVALID_ID'
      }
    });
  }

  // Duplicate key (unique constraint)
  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern)[0];
    logger.warn({ field, ...errorContext }, 'Duplicate key');
    return res.status(HTTP_STATUS.CONFLICT).json({
      success: false,
      error: {
        message: `${field} already exists`,
        code: 'DUPLICATE',
        field
      }
    });
  }

  // JWT errors
  if (err.name === 'JsonWebTokenError') {
    return res.status(HTTP_STATUS.UNAUTHORIZED).json({
      success: false,
      error: { message: 'Invalid token', code: 'INVALID_TOKEN' }
    });
  }

  if (err.name === 'TokenExpiredError') {
    return res.status(HTTP_STATUS.UNAUTHORIZED).json({
      success: false,
      error: { message: 'Token expired', code: 'TOKEN_EXPIRED' }
    });
  }

  // Multer errors (file upload)
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(HTTP_STATUS.BAD_REQUEST).json({
      success: false,
      error: { message: 'File too large', code: 'FILE_TOO_LARGE' }
    });
  }

  // Errores no manejados (inesperados)
  logger.error({ err, ...errorContext }, 'Unhandled error');

  const isDev = process.env.NODE_ENV !== 'production';
  return res.status(HTTP_STATUS.SERVER_ERROR).json({
    success: false,
    error: {
      message: isDev ? err.message : 'Internal server error',
      code: 'SERVER_ERROR',
      ...(isDev && { stack: err.stack })
    }
  });
};

module.exports = errorHandler;
