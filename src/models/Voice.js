const mongoose = require('mongoose');
const { VOICE } = require('../config/constants');

const voiceSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },

  // ========== VOICE INFO ==========
  name: {
    type: String,
    required: [true, 'Voice name is required'],
    trim: true,
    maxlength: [50, 'Name must be less than 50 characters']
  },
  description: {
    type: String,
    maxlength: 500
  },
  category: {
    type: String,
    enum: Object.values(VOICE.CATEGORIES),
    required: true,
    index: true
  },
  language: {
    type: String,
    enum: VOICE.LANGUAGES,
    default: 'es',
    index: true
  },
  tags: [{
    type: String,
    trim: true,
    lowercase: true
  }],

  // ========== AUDIO FILES ==========
  originalAudioUrl: String,
  originalAudioDuration: Number, // segundos
  originalAudioSizeMB: Number,
  
  previewAudioUrl: String, // Audio de muestra (10s)
  thumbnailUrl: String,    // Imagen/avatar de la voz

  // ========== TRAINING (Fish Audio) ==========
  trainingStatus: {
    type: String,
    enum: Object.values(VOICE.STATUS),
    default: VOICE.STATUS.PENDING,
    index: true
  },
  trainingProgress: { type: Number, default: 0, min: 0, max: 100 },
  trainingError: String,
  trainingStartedAt: Date,
  trainingCompletedAt: Date,

  // Fish Audio specific fields
  fishAudioModelId: { type: String, index: true },
  fishAudioVoiceId: String,
  fishAudioJobId: String,

  // ========== METADATA ==========
  isPublic: { type: Boolean, default: false, index: true },
  isNSFW: { type: Boolean, default: false },
  isPremium: { type: Boolean, default: false }, // Solo para Pro plans
  isFeatured: { type: Boolean, default: false, index: true },
  
  downloads: { type: Number, default: 0 },
  likes: { type: Number, default: 0 },
  usageCount: { type: Number, default: 0 },
  views: { type: Number, default: 0 },

  likedBy: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],

  // ========== DEFAULT SETTINGS ==========
  defaultSettings: {
    speed: { type: Number, default: 1.0, min: 0.5, max: 2.0 },
    pitch: { type: Number, default: 0, min: -12, max: 12 },
    emotion: {
      type: String,
      enum: VOICE.EMOTIONS,
      default: 'neutral'
    }
  },

  // ========== RATINGS ==========
  rating: {
    average: { type: Number, default: 0, min: 0, max: 5 },
    count: { type: Number, default: 0 }
  },

  lastUsed: Date,
  publishedAt: Date

}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// ========== INDEXES ==========
voiceSchema.index({ userId: 1, createdAt: -1 });
voiceSchema.index({ isPublic: 1, downloads: -1 });
voiceSchema.index({ isPublic: 1, isFeatured: 1, createdAt: -1 });
voiceSchema.index({ name: 'text', description: 'text', tags: 'text' }); // Full-text search

// ========== VIRTUALS ==========
voiceSchema.virtual('isReady').get(function() {
  return this.trainingStatus === VOICE.STATUS.READY;
});

voiceSchema.virtual('isTraining').get(function() {
  return [VOICE.STATUS.PENDING, VOICE.STATUS.TRAINING].includes(this.trainingStatus);
});

// ========== METHODS ==========
voiceSchema.methods.incrementUsage = async function() {
  this.usageCount += 1;
  this.lastUsed = new Date();
  return this.save();
};

voiceSchema.methods.incrementView = async function() {
  this.views += 1;
  return this.save();
};

voiceSchema.methods.toggleLike = async function(userId) {
  const idx = this.likedBy.findIndex(id => id.equals(userId));
  if (idx === -1) {
    this.likedBy.push(userId);
    this.likes += 1;
  } else {
    this.likedBy.splice(idx, 1);
    this.likes = Math.max(0, this.likes - 1);
  }
  return this.save();
};

voiceSchema.methods.publish = async function() {
  if (this.trainingStatus !== VOICE.STATUS.READY) {
    throw new Error('Voice must be trained before publishing');
  }
  this.isPublic = true;
  this.publishedAt = new Date();
  return this.save();
};

// ========== STATICS ==========
voiceSchema.statics.findPublicCatalog = function(filters = {}, options = {}) {
  const { skip = 0, limit = 20, sort = { downloads: -1 } } = options;
  return this.find({ isPublic: true, ...filters })
    .sort(sort)
    .skip(skip)
    .limit(limit)
    .populate('userId', 'username displayName avatar');
};

voiceSchema.statics.searchCatalog = function(query, options = {}) {
  const { skip = 0, limit = 20 } = options;
  return this.find({
    isPublic: true,
    $text: { $search: query }
  })
    .select({ score: { $meta: 'textScore' } })
    .sort({ score: { $meta: 'textScore' } })
    .skip(skip)
    .limit(limit)
    .populate('userId', 'username displayName avatar');
};

module.exports = mongoose.model('Voice', voiceSchema);
