const mongoose = require('mongoose');

const ttsLogSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  voiceId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Voice',
    required: true,
    index: true
  },

  // Request
  text: { type: String, required: true, maxlength: 5000 },
  textLength: { type: Number, required: true },

  // Settings used
  settings: {
    speed: Number,
    pitch: Number,
    emotion: String,
    language: String
  },

  // Response
  audioUrl: String,
  audioDuration: Number, // segundos
  audioSizeKB: Number,

  // Status
  status: {
    type: String,
    enum: ['queued', 'processing', 'completed', 'failed'],
    default: 'queued',
    index: true
  },
  errorMessage: String,

  // Fish Audio
  fishAudioJobId: String,
  
  // Timing
  queuedAt: { type: Date, default: Date.now },
  startedAt: Date,
  completedAt: Date,
  processingTimeMs: Number,

  // Source (where was it requested from)
  source: {
    type: String,
    enum: ['dashboard', 'obs', 'api', 'chat_command', 'donation', 'subscription'],
    default: 'api'
  },
  metadata: mongoose.Schema.Types.Mixed, // Datos extra (chat username, etc)

  // Billing
  creditsCost: { type: Number, default: 0 }

}, {
  timestamps: true
});

ttsLogSchema.index({ userId: 1, createdAt: -1 });
ttsLogSchema.index({ voiceId: 1, createdAt: -1 });
ttsLogSchema.index({ createdAt: -1 }); // Para analytics

// TTL Index: borrar logs después de 90 días (free users) o 365 (pro)
// Esto se maneja en código, no en MongoDB directamente

ttsLogSchema.methods.markCompleted = async function(audioUrl, duration, sizeKB) {
  this.status = 'completed';
  this.audioUrl = audioUrl;
  this.audioDuration = duration;
  this.audioSizeKB = sizeKB;
  this.completedAt = new Date();
  this.processingTimeMs = this.completedAt - this.queuedAt;
  return this.save();
};

ttsLogSchema.methods.markFailed = async function(errorMessage) {
  this.status = 'failed';
  this.errorMessage = errorMessage;
  this.completedAt = new Date();
  this.processingTimeMs = this.completedAt - this.queuedAt;
  return this.save();
};

// Stats agregadas
ttsLogSchema.statics.getUserStats = async function(userId, startDate, endDate) {
  const match = { userId: mongoose.Types.ObjectId(userId) };
  if (startDate || endDate) {
    match.createdAt = {};
    if (startDate) match.createdAt.$gte = startDate;
    if (endDate) match.createdAt.$lte = endDate;
  }

  const result = await this.aggregate([
    { $match: match },
    {
      $group: {
        _id: null,
        totalRequests: { $sum: 1 },
        completed: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
        failed: { $sum: { $cond: [{ $eq: ['$status', 'failed'] }, 1, 0] } },
        totalDuration: { $sum: '$audioDuration' },
        totalCharacters: { $sum: '$textLength' },
        avgProcessingTime: { $avg: '$processingTimeMs' }
      }
    }
  ]);

  return result[0] || {
    totalRequests: 0, completed: 0, failed: 0,
    totalDuration: 0, totalCharacters: 0, avgProcessingTime: 0
  };
};

module.exports = mongoose.model('TtsLog', ttsLogSchema);
