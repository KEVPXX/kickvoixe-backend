const User = require('../models/User');
const { generateTokens, verifyRefreshToken } = require('../utils/jwt');
const { randomString, hash } = require('../utils/encryption');
const {
  asyncHandler,
  sendSuccess,
  sanitizeUser,
  ConflictError,
  UnauthorizedError,
  NotFoundError,
  generateUsername
} = require('../utils/helpers');
const kickService = require('../services/kickOAuthService');
const emailService = require('../services/emailService');
const logger = require('../utils/logger');

// In-memory password reset tokens (en producción usar Redis)
const resetTokens = new Map();
const RESET_TOKEN_TTL = 60 * 60 * 1000; // 1 hora

setInterval(() => {
  const now = Date.now();
  for (const [token, data] of resetTokens.entries()) {
    if (now - data.createdAt > RESET_TOKEN_TTL) resetTokens.delete(token);
  }
}, 5 * 60 * 1000);

/**
 * POST /auth/signup
 */
const signup = asyncHandler(async (req, res) => {
  const { email, username, password } = req.body;

  // Check duplicates
  const existing = await User.findOne({
    $or: [{ email: email.toLowerCase() }, { username }]
  });

  if (existing) {
    if (existing.email === email.toLowerCase()) {
      throw new ConflictError('Email already registered');
    }
    throw new ConflictError('Username already taken');
  }

  // Create user
  const user = await User.create({
    email,
    username,
    passwordHash: password, // Se hashea en pre-save hook
    displayName: username
  });

  // Generate tokens
  const { accessToken, refreshToken } = generateTokens(user);
  
  await user.incrementLogin(req.ip, req.headers['user-agent']);

  // Send welcome email (no bloquea)
  emailService.sendWelcomeEmail(user).catch(err => 
    logger.error('Welcome email failed:', err)
  );

  logger.info({ userId: user._id, email: user.email }, 'New user signed up');

  return sendSuccess(res, {
    user: sanitizeUser(user),
    accessToken,
    refreshToken
  }, 201);
});

/**
 * POST /auth/login
 */
const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  // Buscar user INCLUYENDO passwordHash (que está hidden por default)
  const user = await User.findOne({ email: email.toLowerCase() })
    .select('+passwordHash');

  if (!user) {
    throw new UnauthorizedError('Invalid credentials');
  }

  if (user.isBanned) {
    throw new UnauthorizedError(`Account banned: ${user.banReason || 'Violation of terms'}`);
  }

  const isValidPassword = await user.comparePassword(password);
  if (!isValidPassword) {
    throw new UnauthorizedError('Invalid credentials');
  }

  // Generate tokens
  const { accessToken, refreshToken } = generateTokens(user);

  await user.incrementLogin(req.ip, req.headers['user-agent']);

  logger.info({ userId: user._id, email: user.email }, 'User logged in');

  return sendSuccess(res, {
    user: sanitizeUser(user),
    accessToken,
    refreshToken
  });
});

/**
 * POST /auth/refresh
 */
const refresh = asyncHandler(async (req, res) => {
  const { refreshToken } = req.body;

  if (!refreshToken) {
    throw new UnauthorizedError('Refresh token required');
  }

  let decoded;
  try {
    decoded = verifyRefreshToken(refreshToken);
  } catch (err) {
    throw new UnauthorizedError('Invalid refresh token');
  }

  const user = await User.findById(decoded.userId);
  if (!user || user.isBanned) {
    throw new UnauthorizedError('User not found or banned');
  }

  const tokens = generateTokens(user);
  return sendSuccess(res, tokens);
});

/**
 * POST /auth/logout
 */
const logout = asyncHandler(async (req, res) => {
  // En este sistema stateless, el cliente solo descarta los tokens
  // En producción, podríamos blacklistar el token en Redis hasta su expiry
  return sendSuccess(res, { message: 'Logged out successfully' });
});

/**
 * GET /auth/kick/authorize
 * Genera la URL de autorización de Kick OAuth
 */
const kickAuthorize = asyncHandler(async (req, res) => {
  const { url, state } = kickService.generateAuthUrl();
  return sendSuccess(res, { url, state });
});

/**
 * GET /auth/kick/callback
 * Callback después de que el user autoriza en Kick
 */
const kickCallback = asyncHandler(async (req, res) => {
  const { code, state, error: oauthError } = req.query;

  if (oauthError) {
    return res.redirect(`${process.env.FRONTEND_URL}/auth.html?error=${oauthError}`);
  }

  if (!code || !state) {
    return res.redirect(`${process.env.FRONTEND_URL}/auth.html?error=missing_params`);
  }

  try {
    // 1. Exchange code por tokens
    const tokens = await kickService.exchangeCodeForTokens(code, state);

    // 2. Obtener info del user
    const kickUser = await kickService.getUserInfo(tokens.accessToken);

    // 3. Buscar o crear user en BD
    let user = await User.findByKickId(kickUser.kickId);

    if (!user && kickUser.email) {
      // Intentar match por email
      user = await User.findByEmail(kickUser.email);
    }

    if (user) {
      // Update Kick info
      user.kickId = kickUser.kickId;
      user.kickUsername = kickUser.kickUsername;
      user.kickAccessToken = tokens.accessToken;
      user.kickRefreshToken = tokens.refreshToken;
      user.kickTokenExpiresAt = tokens.expiresAt;
      if (!user.avatar && kickUser.profilePicture) {
        user.avatar = kickUser.profilePicture;
      }
      await user.save();
    } else {
      // Crear nuevo user
      const email = kickUser.email || `${kickUser.kickUsername}@kick.local`;
      const username = kickUser.kickUsername || generateUsername(email);

      user = await User.create({
        email,
        username,
        displayName: kickUser.kickUsername,
        avatar: kickUser.profilePicture,
        kickId: kickUser.kickId,
        kickUsername: kickUser.kickUsername,
        kickAccessToken: tokens.accessToken,
        kickRefreshToken: tokens.refreshToken,
        kickTokenExpiresAt: tokens.expiresAt,
        isVerified: kickUser.verified
      });

      // Welcome email
      emailService.sendWelcomeEmail(user).catch(err => 
        logger.error('Welcome email failed:', err)
      );
    }

    // 4. Generate JWT y redirigir al frontend con los tokens
    const { accessToken, refreshToken } = generateTokens(user);
    await user.incrementLogin(req.ip, req.headers['user-agent']);

    // Pasar tokens al frontend via URL fragment (seguro: no se logea en server)
    const redirectUrl = `${process.env.FRONTEND_URL}/dashboard.html` +
      `#accessToken=${accessToken}&refreshToken=${refreshToken}`;
    
    return res.redirect(redirectUrl);

  } catch (err) {
    logger.error('Kick OAuth callback failed:', err);
    return res.redirect(`${process.env.FRONTEND_URL}/auth.html?error=oauth_failed`);
  }
});

/**
 * POST /auth/forgot-password
 */
const forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.body;

  const user = await User.findByEmail(email);
  
  // Respuesta consistente para evitar enumeration
  const responseMsg = 'If the email exists, a reset link has been sent';
  
  if (!user) {
    return sendSuccess(res, { message: responseMsg });
  }

  // Generar token único
  const token = randomString(32);
  const tokenHash = hash(token);
  
  resetTokens.set(tokenHash, {
    userId: user._id.toString(),
    createdAt: Date.now()
  });

  // Send email
  await emailService.sendPasswordReset(user, token);

  return sendSuccess(res, { message: responseMsg });
});

/**
 * POST /auth/reset-password
 */
const resetPassword = asyncHandler(async (req, res) => {
  const { token, newPassword } = req.body;

  if (!token || !newPassword) {
    throw new UnauthorizedError('Token and new password required');
  }

  if (newPassword.length < 8) {
    throw new UnauthorizedError('Password must be at least 8 characters');
  }

  const tokenHash = hash(token);
  const tokenData = resetTokens.get(tokenHash);

  if (!tokenData) {
    throw new UnauthorizedError('Invalid or expired reset token');
  }

  const user = await User.findById(tokenData.userId);
  if (!user) {
    resetTokens.delete(tokenHash);
    throw new NotFoundError('User not found');
  }

  user.passwordHash = newPassword;
  await user.save();

  resetTokens.delete(tokenHash);

  logger.info({ userId: user._id }, 'Password reset successful');
  return sendSuccess(res, { message: 'Password reset successful' });
});

/**
 * GET /auth/me - Verifica el token y retorna user
 */
const me = asyncHandler(async (req, res) => {
  return sendSuccess(res, { user: sanitizeUser(req.user) });
});

module.exports = {
  signup,
  login,
  refresh,
  logout,
  kickAuthorize,
  kickCallback,
  forgotPassword,
  resetPassword,
  me
};
