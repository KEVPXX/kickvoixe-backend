const Voice = require('../models/Voice');
const TtsLog = require('../models/TtsLog');
const fishAudioService = require('../services/fishAudioService');
const storageService = require('../services/storageService');
const {
  asyncHandler,
  sendSuccess,
  NotFoundError,
  ForbiddenError,
  PlanLimitError,
  ValidationError,
  buildPagination
} = require('../utils/helpers');
const { VOICE, TTS } = require('../config/constants');
const logger = require('../utils/logger');

/**
 * POST /tts/generate - Generar audio TTS
 */
const generate = asyncHandler(async (req, res) => {
  const { voiceId, text, speed, pitch, emotion, source = 'api' } = req.body;

  // Validar voice existe y está lista
  const voice = await Voice.findById(voiceId);
  if (!voice) throw new NotFoundError('Voice not found');
  
  if (voice.trainingStatus !== VOICE.STATUS.READY) {
    throw new ValidationError('Voice is not ready yet. Wait for training to complete.');
  }

  // Permisos: voice debe ser pública o del user
  if (!voice.isPublic && !voice.userId.equals(req.user._id)) {
    throw new ForbiddenError('You cannot use this voice');
  }

  // Limit chars per plan
  if (req.user.plan === 'free' && text.length > 500) {
    throw new PlanLimitError('Free plan limited to 500 characters per TTS. Upgrade for more.');
  }

  // Crear log
  const ttsLog = await TtsLog.create({
    userId: req.user._id,
    voiceId: voice._id,
    text,
    textLength: text.length,
    settings: {
      speed: speed || voice.defaultSettings.speed,
      pitch: pitch || voice.defaultSettings.pitch,
      emotion: emotion || voice.defaultSettings.emotion,
      language: voice.language
    },
    source,
    status: 'processing',
    startedAt: new Date()
  });

  try {
    // Generar TTS
    const { audioBuffer, sizeBytes } = await fishAudioService.generateTTS({
      text,
      modelId: voice.fishAudioModelId,
      speed: speed || voice.defaultSettings.speed,
      pitch: pitch || voice.defaultSettings.pitch,
      emotion: emotion || voice.defaultSettings.emotion
    });

    // Subir a storage
    const storagePath = storageService.generateTtsPath(
      req.user._id.toString(),
      ttsLog._id.toString()
    );

    const audioUrl = await storageService.uploadAudio(
      audioBuffer,
      storagePath,
      { contentType: 'audio/mpeg' }
    );

    // Estimar duración
    const duration = fishAudioService.estimateDuration(text, speed || 1);

    // Actualizar log
    await ttsLog.markCompleted(audioUrl, duration, sizeBytes / 1024);

    // Incrementar usage de la voz
    voice.incrementUsage().catch(() => {});

    // Incrementar contador de user
    req.user.messagesThisMonth = (req.user.messagesThisMonth || 0) + 1;
    await req.user.save();

    logger.info({ ttsLogId: ttsLog._id, voiceId, textLength: text.length }, 'TTS generated');

    return sendSuccess(res, {
      audioUrl,
      duration,
      ttsId: ttsLog._id,
      voiceName: voice.name
    });

  } catch (err) {
    await ttsLog.markFailed(err.message);
    throw err;
  }
});

/**
 * POST /tts/stream - Stream TTS (baja latencia)
 */
const generateStream = asyncHandler(async (req, res) => {
  const { voiceId, text, speed } = req.body;

  const voice = await Voice.findById(voiceId);
  if (!voice || voice.trainingStatus !== VOICE.STATUS.READY) {
    throw new ValidationError('Voice not available');
  }

  if (!voice.isPublic && !voice.userId.equals(req.user._id)) {
    throw new ForbiddenError('You cannot use this voice');
  }

  try {
    const stream = await fishAudioService.generateTTSStream({
      text,
      modelId: voice.fishAudioModelId,
      speed: speed || voice.defaultSettings.speed
    });

    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Transfer-Encoding', 'chunked');
    
    stream.pipe(res);
  } catch (err) {
    logger.error('TTS stream failed:', err);
    res.status(500).json({ error: 'TTS streaming failed' });
  }
});

/**
 * GET /tts/status/:jobId - Estado de generación
 */
const getStatus = asyncHandler(async (req, res) => {
  const ttsLog = await TtsLog.findById(req.params.jobId);
  if (!ttsLog) throw new NotFoundError('TTS job not found');
  
  if (!ttsLog.userId.equals(req.user._id)) {
    throw new ForbiddenError('Not your TTS job');
  }

  return sendSuccess(res, {
    status: ttsLog.status,
    audioUrl: ttsLog.audioUrl,
    duration: ttsLog.audioDuration,
    error: ttsLog.errorMessage
  });
});

/**
 * GET /tts/logs - Historial de TTS del user
 */
const getLogs = asyncHandler(async (req, res) => {
  const { page, limit, status, voiceId } = req.query;
  const filter = { userId: req.user._id };
  
  if (status) filter.status = status;
  if (voiceId) filter.voiceId = voiceId;

  const total = await TtsLog.countDocuments(filter);
  const pagination = buildPagination(page, limit, total);

  const logs = await TtsLog.find(filter)
    .sort({ createdAt: -1 })
    .skip(pagination.skip)
    .limit(pagination.limit)
    .populate('voiceId', 'name category');

  return sendSuccess(res, { logs }, 200, { pagination });
});

/**
 * DELETE /tts/logs/:id - Eliminar log (y audio)
 */
const deleteLog = asyncHandler(async (req, res) => {
  const ttsLog = await TtsLog.findById(req.params.id);
  if (!ttsLog) throw new NotFoundError('TTS log not found');
  
  if (!ttsLog.userId.equals(req.user._id)) {
    throw new ForbiddenError('Not your TTS log');
  }

  // Borrar audio del storage
  if (ttsLog.audioUrl) {
    const pathMatch = ttsLog.audioUrl.match(/\.appspot\.com\/(.+)$/);
    if (pathMatch) storageService.deleteFile(pathMatch[1]).catch(() => {});
  }

  await ttsLog.deleteOne();
  return sendSuccess(res, { message: 'TTS log deleted' });
});

/**
 * GET /tts/stats - Stats del user
 */
const getStats = asyncHandler(async (req, res) => {
  const { startDate, endDate } = req.query;
  
  const stats = await TtsLog.getUserStats(
    req.user._id,
    startDate ? new Date(startDate) : null,
    endDate ? new Date(endDate) : null
  );

  return sendSuccess(res, { stats });
});

module.exports = {
  generate,
  generateStream,
  getStatus,
  getLogs,
  deleteLog,
  getStats
};
