const jwt = require('jsonwebtoken');
const { JWT } = require('../config/constants');
const logger = require('./logger');

/**
 * Genera access token y refresh token para un usuario
 */
const generateTokens = (user) => {
  const payload = {
    userId: user._id.toString(),
    email: user.email,
    username: user.username,
    plan: user.plan
  };

  const accessToken = jwt.sign(payload, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRY || JWT.ACCESS_EXPIRY,
    issuer: JWT.ISSUER
  });

  const refreshToken = jwt.sign(
    { userId: user._id.toString(), type: 'refresh' },
    process.env.JWT_REFRESH_SECRET,
    {
      expiresIn: process.env.JWT_REFRESH_EXPIRY || JWT.REFRESH_EXPIRY,
      issuer: JWT.ISSUER
    }
  );

  return { accessToken, refreshToken };
};

/**
 * Verifica un access token
 */
const verifyAccessToken = (token) => {
  try {
    return jwt.verify(token, process.env.JWT_SECRET, {
      issuer: JWT.ISSUER
    });
  } catch (err) {
    logger.debug('Token verification failed:', err.message);
    throw err;
  }
};

/**
 * Verifica un refresh token
 */
const verifyRefreshToken = (token) => {
  try {
    const decoded = jwt.verify(token, process.env.JWT_REFRESH_SECRET, {
      issuer: JWT.ISSUER
    });

    if (decoded.type !== 'refresh') {
      throw new Error('Invalid token type');
    }

    return decoded;
  } catch (err) {
    logger.debug('Refresh token verification failed:', err.message);
    throw err;
  }
};

/**
 * Decodifica un token sin verificarlo (para debugging)
 */
const decodeToken = (token) => {
  return jwt.decode(token);
};

/**
 * Extrae token del header Authorization
 */
const extractTokenFromHeader = (req) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  return authHeader.substring(7);
};

module.exports = {
  generateTokens,
  verifyAccessToken,
  verifyRefreshToken,
  decodeToken,
  extractTokenFromHeader
};
