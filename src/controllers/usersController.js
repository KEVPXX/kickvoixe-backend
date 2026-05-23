const User = require('../models/User');
const {
  asyncHandler,
  sendSuccess,
  sanitizeUser,
  NotFoundError,
  ForbiddenError
} = require('../utils/helpers');
const kickService = require('../services/kickOAuthService');
const logger = require('../utils/logger');

/**
 * GET /users/profile - Mi perfil
 */
const getProfile = asyncHandler(async (req, res) => {
  return sendSuccess(res, { user: sanitizeUser(req.user) });
});

/**
 * PUT /users/profile - Actualizar perfil
 */
const updateProfile = asyncHandler(async (req, res) => {
  const { displayName, bio, avatar, preferredLanguage } = req.body;
  
  if (displayName !== undefined) req.user.displayName = displayName;
  if (bio !== undefined) req.user.bio = bio;
  if (avatar !== undefined) req.user.avatar = avatar;
  if (preferredLanguage !== undefined) req.user.preferredLanguage = preferredLanguage;

  await req.user.save();

  return sendSuccess(res, { user: sanitizeUser(req.user) });
});

/**
 * PUT /users/settings - Actualizar preferencias
 */
const updateSettings = asyncHandler(async (req, res) => {
  const { streamMode } = req.body;
  
  if (typeof streamMode === 'boolean') {
    req.user.streamMode = streamMode;
  }

  await req.user.save();
  return sendSuccess(res, { user: sanitizeUser(req.user) });
});

/**
 * GET /users/:userId - Perfil público
 */
const getPublicProfile = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.userId)
    .select('username displayName avatar bio plan createdAt');
  
  if (!user || user.isBanned) {
    throw new NotFoundError('User not found');
  }

  return sendSuccess(res, { user });
});

/**
 * GET /users/stats - Stats del usuario
 */
const getStats = asyncHandler(async (req, res) => {
  const Voice = require('../models/Voice');
  const TtsLog = require('../models/TtsLog');

  const [voiceCount, ttsStats] = await Promise.all([
    Voice.countDocuments({ userId: req.user._id }),
    TtsLog.getUserStats(req.user._id)
  ]);

  return sendSuccess(res, {
    stats: {
      voicesCreated: voiceCount,
      voicesLimit: req.user.planLimits.voices,
      voicesRemaining: req.user.voicesRemaining,
      ttsMessages: ttsStats.totalRequests,
      ttsCompleted: ttsStats.completed,
      ttsFailed: ttsStats.failed,
      totalAudioMinutes: Math.round((ttsStats.totalDuration || 0) / 60),
      totalCharacters: ttsStats.totalCharacters,
      plan: req.user.plan,
      memberSince: req.user.createdAt
    }
  });
});

/**
 * POST /users/disconnect/:provider - Desconectar OAuth (kick, discord, twitch)
 */
const disconnectProvider = asyncHandler(async (req, res) => {
  const { provider } = req.params;

  if (provider === 'kick') {
    // Revocar tokens en Kick
    if (req.user.kickAccessToken) {
      await kickService.revokeToken(req.user.kickAccessToken).catch(() => {});
    }
    
    req.user.kickId = null;
    req.user.kickUsername = null;
    req.user.kickAccessToken = null;
    req.user.kickRefreshToken = null;
    req.user.kickTokenExpiresAt = null;
  } else if (provider === 'discord' || provider === 'twitch') {
    if (req.user.connectedAccounts?.[provider]) {
      req.user.connectedAccounts[provider] = undefined;
    }
  } else {
    throw new ForbiddenError('Invalid provider');
  }

  await req.user.save();
  
  logger.info({ userId: req.user._id, provider }, 'Provider disconnected');
  return sendSuccess(res, { 
    message: `${provider} disconnected successfully`,
    user: sanitizeUser(req.user)
  });
});

/**
 * DELETE /users/me - Eliminar cuenta
 */
const deleteAccount = asyncHandler(async (req, res) => {
  const { password } = req.body;

  // Re-fetch con password
  const user = await User.findById(req.user._id).select('+passwordHash');
  
  if (user.passwordHash) {
    if (!password) {
      throw new ForbiddenError('Password required to delete account');
    }
    const isValid = await user.comparePassword(password);
    if (!isValid) {
      throw new ForbiddenError('Invalid password');
    }
  }

  // Soft delete: marcar como banned y limpiar info sensible
  user.isBanned = true;
  user.banReason = 'Account deleted by user';
  user.email = `deleted_${user._id}@kickvoixe.deleted`;
  user.passwordHash = null;
  user.kickAccessToken = null;
  user.kickRefreshToken = null;
  await user.save();

  logger.info({ userId: user._id }, 'Account deleted');
  return sendSuccess(res, { message: 'Account deleted successfully' });
});

module.exports = {
  getProfile,
  updateProfile,
  updateSettings,
  getPublicProfile,
  getStats,
  disconnectProvider,
  deleteAccount
};
