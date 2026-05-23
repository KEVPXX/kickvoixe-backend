const User = require('../models/User');
const { verifyAccessToken, extractTokenFromHeader } = require('../utils/jwt');
const { UnauthorizedError, ForbiddenError, asyncHandler } = require('../utils/helpers');
const logger = require('../utils/logger');

/**
 * Middleware principal de autenticación
 * Verifica JWT y carga el usuario en req.user
 */
const authMiddleware = asyncHandler(async (req, res, next) => {
  const token = extractTokenFromHeader(req);
  
  if (!token) {
    throw new UnauthorizedError('No token provided');
  }

  let decoded;
  try {
    decoded = verifyAccessToken(token);
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw new UnauthorizedError('Token expired');
    }
    throw new UnauthorizedError('Invalid token');
  }

  // Cargar usuario actualizado de la BD
  const user = await User.findById(decoded.userId);
  
  if (!user) {
    throw new UnauthorizedError('User no longer exists');
  }

  if (user.isBanned) {
    throw new ForbiddenError(`Account banned: ${user.banReason || 'Violation of terms'}`);
  }

  req.user = user;
  req.userId = user._id.toString();
  next();
});

/**
 * Middleware opcional de autenticación
 * Si hay token válido, carga el user. Si no, continúa sin error.
 */
const optionalAuth = asyncHandler(async (req, res, next) => {
  const token = extractTokenFromHeader(req);
  
  if (!token) return next();

  try {
    const decoded = verifyAccessToken(token);
    const user = await User.findById(decoded.userId);
    if (user && !user.isBanned) {
      req.user = user;
      req.userId = user._id.toString();
    }
  } catch (err) {
    // Token inválido, pero no es error - continuar sin user
    logger.debug('Optional auth failed:', err.message);
  }

  next();
});

/**
 * Middleware para verificar que el user tiene plan Pro
 */
const requirePro = (req, res, next) => {
  if (!req.user) {
    return next(new UnauthorizedError());
  }

  if (req.user.plan === 'free') {
    return next(new ForbiddenError('Pro plan required for this feature'));
  }

  next();
};

/**
 * Middleware para verificar plan específico
 */
const requirePlan = (...plans) => {
  return (req, res, next) => {
    if (!req.user) return next(new UnauthorizedError());
    
    if (!plans.includes(req.user.plan)) {
      return next(new ForbiddenError(
        `This feature requires one of: ${plans.join(', ')}`
      ));
    }

    next();
  };
};

/**
 * Middleware para verificar email verificado
 */
const requireVerified = (req, res, next) => {
  if (!req.user) return next(new UnauthorizedError());
  
  if (!req.user.isVerified) {
    return next(new ForbiddenError('Email verification required'));
  }

  next();
};

/**
 * Middleware para verificar ownership de recurso
 * Uso: requireOwnership('voiceId') - verifica que req.user._id === resource.userId
 */
const requireOwnership = (resourceParam = 'id', Model) => {
  return asyncHandler(async (req, res, next) => {
    const resourceId = req.params[resourceParam];
    const resource = await Model.findById(resourceId);
    
    if (!resource) {
      return res.status(404).json({ error: 'Resource not found' });
    }

    if (!resource.userId.equals(req.user._id)) {
      return next(new ForbiddenError('You do not own this resource'));
    }

    req.resource = resource;
    next();
  });
};

module.exports = {
  authMiddleware,
  optionalAuth,
  requirePro,
  requirePlan,
  requireVerified,
  requireOwnership
};
