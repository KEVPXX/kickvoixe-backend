const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const logger = require('../utils/logger');
const User = require('../models/User');

/**
 * Inicializa Socket.io para real-time:
 * - TTS streaming progress
 * - Voice training updates
 * - Kick chat events (donations, subs, mensajes)
 * - Notificaciones in-app
 */
const initSocketServer = (httpServer) => {
  const io = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => {
        const allowed = process.env.ALLOWED_ORIGINS?.split(',') || [];
        if (!origin || allowed.includes(origin) || process.env.NODE_ENV !== 'production') {
          callback(null, true);
        } else {
          callback(new Error('Not allowed by CORS'));
        }
      },
      credentials: true
    },
    pingTimeout: 60000,
    pingInterval: 25000
  });

  // ==================== AUTH MIDDLEWARE ====================
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token || 
                    socket.handshake.headers?.authorization?.replace('Bearer ', '');

      if (!token) {
        return next(new Error('Authentication required'));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.userId);

      if (!user || user.isBanned) {
        return next(new Error('User not found or banned'));
      }

      socket.userId = user._id.toString();
      socket.user = user;
      next();
    } catch (err) {
      logger.warn('Socket auth failed:', err.message);
      next(new Error('Invalid token'));
    }
  });

  // ==================== CONNECTION ====================
  io.on('connection', (socket) => {
    logger.info({ userId: socket.userId, socketId: socket.id }, '🔌 Socket connected');

    // Auto-join al room del user (para enviar eventos específicos)
    socket.join(`user:${socket.userId}`);

    // ==================== EVENTS: CLIENT → SERVER ====================
    
    /**
     * Subscribe a updates de training de una voz
     */
    socket.on('voice:subscribe', (voiceId) => {
      socket.join(`voice:${voiceId}`);
      logger.debug(`User ${socket.userId} subscribed to voice ${voiceId}`);
    });

    socket.on('voice:unsubscribe', (voiceId) => {
      socket.leave(`voice:${voiceId}`);
    });

    /**
     * Subscribe a eventos de Kick chat (para alertas TTS)
     */
    socket.on('kick:subscribe', (channelId) => {
      if (socket.user.kickId === channelId.toString()) {
        socket.join(`kick:${channelId}`);
        logger.debug(`User ${socket.userId} subscribed to Kick channel ${channelId}`);
      }
    });

    /**
     * Heartbeat para mantener conexión
     */
    socket.on('ping', () => {
      socket.emit('pong', { timestamp: Date.now() });
    });

    // ==================== DISCONNECT ====================
    socket.on('disconnect', (reason) => {
      logger.info({ userId: socket.userId, reason }, '🔌 Socket disconnected');
    });

    socket.on('error', (err) => {
      logger.error('Socket error:', err);
    });
  });

  return io;
};

// ==================== EMIT HELPERS ====================
// Estas funciones se usan desde controllers para emitir eventos

/**
 * Emitir progreso de training de voz al user owner
 */
const emitVoiceProgress = (io, userId, voiceId, progress, status) => {
  io.to(`user:${userId}`).emit('voice:progress', {
    voiceId,
    progress,
    status,
    timestamp: Date.now()
  });
};

/**
 * Emitir cuando voz está lista
 */
const emitVoiceReady = (io, userId, voice) => {
  io.to(`user:${userId}`).emit('voice:ready', {
    voiceId: voice._id,
    name: voice.name,
    timestamp: Date.now()
  });
};

/**
 * Emitir cuando training falla
 */
const emitVoiceFailed = (io, userId, voiceId, error) => {
  io.to(`user:${userId}`).emit('voice:failed', {
    voiceId,
    error,
    timestamp: Date.now()
  });
};

/**
 * Emitir TTS completado (para reproducir en OBS browser source)
 */
const emitTtsReady = (io, userId, ttsData) => {
  io.to(`user:${userId}`).emit('tts:ready', {
    audioUrl: ttsData.audioUrl,
    duration: ttsData.duration,
    voiceName: ttsData.voiceName,
    text: ttsData.text,
    metadata: ttsData.metadata,
    timestamp: Date.now()
  });
};

/**
 * Emitir evento de Kick (chat message, sub, donation)
 */
const emitKickEvent = (io, channelId, eventType, payload) => {
  io.to(`kick:${channelId}`).emit(`kick:${eventType}`, {
    ...payload,
    timestamp: Date.now()
  });
};

/**
 * Notificación general al user
 */
const emitNotification = (io, userId, notification) => {
  io.to(`user:${userId}`).emit('notification', {
    type: notification.type || 'info', // info, success, warning, error
    title: notification.title,
    message: notification.message,
    actionUrl: notification.actionUrl,
    timestamp: Date.now()
  });
};

module.exports = {
  initSocketServer,
  emitVoiceProgress,
  emitVoiceReady,
  emitVoiceFailed,
  emitTtsReady,
  emitKickEvent,
  emitNotification
};
