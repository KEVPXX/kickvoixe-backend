const Voice = require('../models/Voice');
const User = require('../models/User');
const fishAudioService = require('../services/fishAudioService');
const storageService = require('../services/storageService');
const emailService = require('../services/emailService');
const {
  asyncHandler,
  sendSuccess,
  NotFoundError,
  ForbiddenError,
  PlanLimitError,
  ValidationError,
  buildPagination
} = require('../utils/helpers');
const { VOICE } = require('../config/constants');
const logger = require('../utils/logger');

/**
 * GET /voices - Mis voces (protegido)
 */
const getMyVoices = asyncHandler(async (req, res) => {
  const { page, limit, status, search } = req.query;
  const filter = { userId: req.user._id };
  
  if (status) filter.trainingStatus = status;
  if (search) filter.name = { $regex: search, $options: 'i' };

  const total = await Voice.countDocuments(filter);
  const pagination = buildPagination(page, limit, total);

  const voices = await Voice.find(filter)
    .sort({ createdAt: -1 })
    .skip(pagination.skip)
    .limit(pagination.limit);

  return sendSuccess(res, { voices }, 200, { pagination });
});

/**
 * POST /voices - Crear nueva voz (upload + training)
 */
const createVoice = asyncHandler(async (req, res) => {
  // Validar plan limits
  if (!req.user.canCreateVoice()) {
    throw new PlanLimitError(
      `You've reached your voice limit (${req.user.planLimits.voices}). Upgrade to Pro for unlimited voices.`
    );
  }

  const { name, description, language = 'es', category = 'clone', tags = [], isPublic = false } = req.body;

  if (!req.file) {
    throw new ValidationError('Audio file is required');
  }

  // Validar tamaño y duración
  const sizeMB = req.file.size / (1024 * 1024);
  if (sizeMB > VOICE.MAX_AUDIO_SIZE_MB) {
    throw new ValidationError(`Audio file too large. Max ${VOICE.MAX_AUDIO_SIZE_MB}MB`);
  }

  // Crear voice doc en BD primero (para tener ID)
  const voice = await Voice.create({
    userId: req.user._id,
    name,
    description,
    language,
    category,
    tags,
    isPublic,
    trainingStatus: VOICE.STATUS.PENDING,
    trainingStartedAt: new Date()
  });

  try {
    // Subir audio a Firebase Storage
    const storagePath = storageService.generateVoicePath(
      req.user._id.toString(),
      voice._id.toString(),
      'training'
    );

    const audioUrl = await storageService.uploadAudio(
      req.file.buffer,
      storagePath,
      { contentType: req.file.mimetype }
    );

    voice.originalAudioUrl = audioUrl;
    voice.originalAudioSizeMB = sizeMB;
    await voice.save();

    // Iniciar training en Fish Audio (async)
    fishAudioService.createVoiceModel(req.file.buffer, req.file.originalname, {
      title: name,
      description,
      language
    }).then(async (result) => {
      voice.fishAudioModelId = result.modelId;
      voice.fishAudioJobId = result.modelId;
      voice.trainingStatus = result.status === 'trained' ? VOICE.STATUS.READY : VOICE.STATUS.TRAINING;
      await voice.save();

      // Si está ready inmediatamente, notificar
      if (voice.trainingStatus === VOICE.STATUS.READY) {
        voice.trainingCompletedAt = new Date();
        await voice.save();
        emailService.sendVoiceReady(req.user, voice).catch(() => {});
      }

      // Polling cada 30 segundos hasta que esté ready (en producción usar webhooks)
      pollTrainingStatus(voice._id, req.user._id);
    }).catch(async (err) => {
      logger.error('Fish Audio training failed:', err);
      voice.trainingStatus = VOICE.STATUS.FAILED;
      voice.trainingError = err.message;
      await voice.save();
    });

    // Incrementar contador del user
    await req.user.incrementVoiceCount();

    logger.info({ voiceId: voice._id, userId: req.user._id }, 'Voice created, training started');
    return sendSuccess(res, { voice }, 201);

  } catch (err) {
    // Rollback: borrar voice si falló el upload
    await Voice.findByIdAndDelete(voice._id);
    throw err;
  }
});

/**
 * Polling para checkear status de training (TODO: reemplazar con webhooks)
 */
const pollTrainingStatus = async (voiceId, userId, attempt = 0) => {
  if (attempt > 60) return; // Max 30 minutos (60 * 30s)

  setTimeout(async () => {
    try {
      const voice = await Voice.findById(voiceId);
      if (!voice || voice.trainingStatus === VOICE.STATUS.READY) return;

      const status = await fishAudioService.getModelStatus(voice.fishAudioModelId);
      
      voice.trainingProgress = status.progress || voice.trainingProgress;
      
      if (status.status === 'trained') {
        voice.trainingStatus = VOICE.STATUS.READY;
        voice.trainingCompletedAt = new Date();
        await voice.save();

        const user = await User.findById(userId);
        if (user) emailService.sendVoiceReady(user, voice).catch(() => {});
        return;
      } else if (status.status === 'failed') {
        voice.trainingStatus = VOICE.STATUS.FAILED;
        voice.trainingError = status.error;
        await voice.save();
        return;
      }

      await voice.save();
      pollTrainingStatus(voiceId, userId, attempt + 1);
    } catch (err) {
      logger.error('Training poll failed:', err);
    }
  }, 30000); // 30 segundos
};

/**
 * GET /voices/:id - Detalles de una voz
 */
const getVoice = asyncHandler(async (req, res) => {
  const voice = await Voice.findById(req.params.id)
    .populate('userId', 'username displayName avatar');

  if (!voice) throw new NotFoundError('Voice not found');

  // Si es privada, solo el owner puede verla
  if (!voice.isPublic && (!req.user || !voice.userId.equals(req.user._id))) {
    throw new ForbiddenError('This voice is private');
  }

  // Incrementar views si no es el owner
  if (req.user && !voice.userId.equals(req.user._id)) {
    voice.incrementView().catch(() => {});
  }

  return sendSuccess(res, { voice });
});

/**
 * PUT /voices/:id - Actualizar voz
 */
const updateVoice = asyncHandler(async (req, res) => {
  const voice = await Voice.findById(req.params.id);
  if (!voice) throw new NotFoundError('Voice not found');
  
  if (!voice.userId.equals(req.user._id)) {
    throw new ForbiddenError('You do not own this voice');
  }

  const { name, description, isPublic, tags, defaultSettings } = req.body;

  if (name !== undefined) voice.name = name;
  if (description !== undefined) voice.description = description;
  if (Array.isArray(tags)) voice.tags = tags;
  
  if (typeof isPublic === 'boolean') {
    if (isPublic && voice.trainingStatus !== VOICE.STATUS.READY) {
      throw new ValidationError('Voice must be trained before publishing');
    }
    if (isPublic && !voice.publishedAt) voice.publishedAt = new Date();
    voice.isPublic = isPublic;
  }

  if (defaultSettings) {
    Object.assign(voice.defaultSettings, defaultSettings);
  }

  await voice.save();
  return sendSuccess(res, { voice });
});

/**
 * DELETE /voices/:id - Eliminar voz
 */
const deleteVoice = asyncHandler(async (req, res) => {
  const voice = await Voice.findById(req.params.id);
  if (!voice) throw new NotFoundError('Voice not found');
  
  if (!voice.userId.equals(req.user._id)) {
    throw new ForbiddenError('You do not own this voice');
  }

  // Limpiar recursos
  if (voice.fishAudioModelId) {
    fishAudioService.deleteModel(voice.fishAudioModelId).catch(() => {});
  }
  if (voice.originalAudioUrl) {
    // Extraer path del URL
    const pathMatch = voice.originalAudioUrl.match(/\.appspot\.com\/(.+)$/);
    if (pathMatch) storageService.deleteFile(pathMatch[1]).catch(() => {});
  }

  await voice.deleteOne();
  
  logger.info({ voiceId: voice._id, userId: req.user._id }, 'Voice deleted');
  return sendSuccess(res, { message: 'Voice deleted successfully' });
});

/**
 * POST /voices/:id/publish - Publicar al catálogo público
 */
const publishVoice = asyncHandler(async (req, res) => {
  const voice = await Voice.findById(req.params.id);
  if (!voice) throw new NotFoundError('Voice not found');
  
  if (!voice.userId.equals(req.user._id)) {
    throw new ForbiddenError('You do not own this voice');
  }

  await voice.publish();
  return sendSuccess(res, { voice });
});

/**
 * POST /voices/:id/like - Like/unlike voz
 */
const likeVoice = asyncHandler(async (req, res) => {
  const voice = await Voice.findById(req.params.id);
  if (!voice) throw new NotFoundError('Voice not found');
  if (!voice.isPublic) throw new ForbiddenError('Cannot like private voices');

  await voice.toggleLike(req.user._id);
  const isLiked = voice.likedBy.some(id => id.equals(req.user._id));
  
  return sendSuccess(res, { liked: isLiked, totalLikes: voice.likes });
});

/**
 * GET /voices/catalog - Catálogo público (sin auth)
 */
const getCatalog = asyncHandler(async (req, res) => {
  const { page, limit, sort = 'popular', category, language } = req.query;

  const filter = { isPublic: true, trainingStatus: VOICE.STATUS.READY };
  if (category) filter.category = category;
  if (language) filter.language = language;

  const sortOptions = {
    popular: { downloads: -1, likes: -1 },
    trending: { usageCount: -1, createdAt: -1 },
    newest: { publishedAt: -1 },
    oldest: { publishedAt: 1 },
    name: { name: 1 }
  };

  const total = await Voice.countDocuments(filter);
  const pagination = buildPagination(page, limit, total);

  const voices = await Voice.find(filter)
    .sort(sortOptions[sort] || sortOptions.popular)
    .skip(pagination.skip)
    .limit(pagination.limit)
    .populate('userId', 'username displayName avatar');

  return sendSuccess(res, { voices }, 200, { pagination });
});

/**
 * GET /voices/catalog/search - Buscar en catálogo
 */
const searchCatalog = asyncHandler(async (req, res) => {
  const { q, page, limit, category, language } = req.query;

  if (!q || q.length < 2) {
    throw new ValidationError('Search query must be at least 2 characters');
  }

  const filter = {
    isPublic: true,
    trainingStatus: VOICE.STATUS.READY,
    $or: [
      { name: { $regex: q, $options: 'i' } },
      { description: { $regex: q, $options: 'i' } },
      { tags: { $regex: q, $options: 'i' } }
    ]
  };

  if (category) filter.category = category;
  if (language) filter.language = language;

  const total = await Voice.countDocuments(filter);
  const pagination = buildPagination(page, limit, total);

  const voices = await Voice.find(filter)
    .sort({ downloads: -1 })
    .skip(pagination.skip)
    .limit(pagination.limit)
    .populate('userId', 'username displayName avatar');

  return sendSuccess(res, { voices, query: q }, 200, { pagination });
});

/**
 * GET /voices/:id/status - Check training status
 */
const getTrainingStatus = asyncHandler(async (req, res) => {
  const voice = await Voice.findById(req.params.id);
  if (!voice) throw new NotFoundError('Voice not found');
  
  if (!voice.userId.equals(req.user._id)) {
    throw new ForbiddenError('You do not own this voice');
  }

  // Refresh status si está training
  if (voice.isTraining && voice.fishAudioModelId) {
    try {
      const status = await fishAudioService.getModelStatus(voice.fishAudioModelId);
      voice.trainingProgress = status.progress;
      
      if (status.status === 'trained') {
        voice.trainingStatus = VOICE.STATUS.READY;
        voice.trainingCompletedAt = new Date();
      } else if (status.status === 'failed') {
        voice.trainingStatus = VOICE.STATUS.FAILED;
        voice.trainingError = status.error;
      }
      
      await voice.save();
    } catch (err) {
      logger.error('Status check failed:', err);
    }
  }

  return sendSuccess(res, {
    status: voice.trainingStatus,
    progress: voice.trainingProgress,
    error: voice.trainingError
  });
});

module.exports = {
  getMyVoices,
  createVoice,
  getVoice,
  updateVoice,
  deleteVoice,
  publishVoice,
  likeVoice,
  getCatalog,
  searchCatalog,
  getTrainingStatus
};
