const { HTTP_STATUS } = require('../config/constants');

/**
 * Error customizado para API
 */
class APIError extends Error {
  constructor(message, statusCode = 500, code = null, details = null) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

class ValidationError extends APIError {
  constructor(message, details = null) {
    super(message, HTTP_STATUS.UNPROCESSABLE, 'VALIDATION_ERROR', details);
  }
}

class UnauthorizedError extends APIError {
  constructor(message = 'Unauthorized') {
    super(message, HTTP_STATUS.UNAUTHORIZED, 'UNAUTHORIZED');
  }
}

class ForbiddenError extends APIError {
  constructor(message = 'Forbidden') {
    super(message, HTTP_STATUS.FORBIDDEN, 'FORBIDDEN');
  }
}

class NotFoundError extends APIError {
  constructor(message = 'Resource not found') {
    super(message, HTTP_STATUS.NOT_FOUND, 'NOT_FOUND');
  }
}

class ConflictError extends APIError {
  constructor(message) {
    super(message, HTTP_STATUS.CONFLICT, 'CONFLICT');
  }
}

class RateLimitError extends APIError {
  constructor(message = 'Too many requests') {
    super(message, HTTP_STATUS.TOO_MANY, 'RATE_LIMIT');
  }
}

class PlanLimitError extends APIError {
  constructor(message = 'Plan limit exceeded') {
    super(message, HTTP_STATUS.FORBIDDEN, 'PLAN_LIMIT');
  }
}

/**
 * Wrapper para async route handlers
 * Captura errores automáticamente y los pasa al error handler
 */
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

/**
 * Helper para respuestas exitosas
 */
const sendSuccess = (res, data, statusCode = HTTP_STATUS.OK, meta = null) => {
  const response = { success: true, data };
  if (meta) response.meta = meta;
  return res.status(statusCode).json(response);
};

/**
 * Helper para respuestas de error (sin throw)
 */
const sendError = (res, message, statusCode = HTTP_STATUS.BAD_REQUEST, code = null) => {
  return res.status(statusCode).json({
    success: false,
    error: { message, code }
  });
};

/**
 * Helper para paginación
 */
const buildPagination = (page, limit, total) => {
  page = parseInt(page) || 1;
  limit = Math.min(parseInt(limit) || 20, 100);
  const totalPages = Math.ceil(total / limit);

  return {
    page,
    limit,
    total,
    totalPages,
    hasNext: page < totalPages,
    hasPrev: page > 1,
    skip: (page - 1) * limit
  };
};

/**
 * Sanitiza un objeto user para no exponer datos sensibles
 */
const sanitizeUser = (user) => {
  if (!user) return null;
  const obj = user.toObject ? user.toObject() : { ...user };
  delete obj.passwordHash;
  delete obj.kickAccessToken;
  delete obj.kickRefreshToken;
  delete obj.__v;
  return obj;
};

/**
 * Genera username único en base a email
 */
const generateUsername = (email) => {
  const base = email.split('@')[0].toLowerCase().replace(/[^a-z0-9]/g, '');
  const random = Math.random().toString(36).substring(2, 6);
  return `${base}_${random}`;
};

module.exports = {
  APIError,
  ValidationError,
  UnauthorizedError,
  ForbiddenError,
  NotFoundError,
  ConflictError,
  RateLimitError,
  PlanLimitError,
  asyncHandler,
  sendSuccess,
  sendError,
  buildPagination,
  sanitizeUser,
  generateUsername
};
