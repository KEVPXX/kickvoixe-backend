const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { PLANS, PLAN_LIMITS } = require('../config/constants');
const { encrypt, decrypt } = require('../utils/encryption');

const userSchema = new mongoose.Schema({
  // ========== AUTH ==========
  email: {
    type: String,
    required: [true, 'Email is required'],
    unique: true,
    lowercase: true,
    trim: true,
    match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Invalid email format']
  },
  username: {
    type: String,
    required: [true, 'Username is required'],
    unique: true,
    trim: true,
    minlength: [3, 'Username must be at least 3 characters'],
    maxlength: [30, 'Username must be less than 30 characters'],
    match: [/^[a-zA-Z0-9_]+$/, 'Username can only contain letters, numbers, and underscores']
  },
  passwordHash: {
    type: String,
    select: false  // No incluir por defecto en queries
  },

  // ========== KICK OAUTH ==========
  kickId: {
    type: String,
    unique: true,
    sparse: true,
    index: true
  },
  kickUsername: String,
  kickAccessToken: {
    type: String,
    select: false,
    set: function(token) {
      return token ? encrypt(token) : null;
    },
    get: function(token) {
      return token ? decrypt(token) : null;
    }
  },
  kickRefreshToken: {
    type: String,
    select: false,
    set: function(token) {
      return token ? encrypt(token) : null;
    },
    get: function(token) {
      return token ? decrypt(token) : null;
    }
  },
  kickTokenExpiresAt: Date,

  // ========== PROFILE ==========
  displayName: {
    type: String,
    maxlength: 50
  },
  avatar: String,
  bio: {
    type: String,
    maxlength: 200
  },

  // ========== SUBSCRIPTION ==========
  plan: {
    type: String,
    enum: Object.values(PLANS),
    default: PLANS.FREE,
    index: true
  },
  stripeCustomerId: {
    type: String,
    index: true,
    sparse: true
  },
  subscriptionId: String,
  subscriptionStatus: {
    type: String,
    enum: ['active', 'canceled', 'past_due', 'trialing', 'incomplete', null],
    default: null
  },
  billingCycle: {
    startDate: Date,
    endDate: Date,
    nextBillingDate: Date
  },

  // ========== USAGE (reset mensual) ==========
  voicesCreatedThisMonth: { type: Number, default: 0 },
  messagesThisMonth: { type: Number, default: 0 },
  voiceStorageUsedMB: { type: Number, default: 0 },
  lastUsageResetAt: { type: Date, default: Date.now },

  // ========== PREFERENCES ==========
  streamMode: { type: Boolean, default: true }, // true=streamer, false=viewer
  preferredLanguage: { type: String, default: 'es' },
  
  connectedAccounts: {
    discord: {
      id: String,
      username: String,
      accessToken: { type: String, select: false }
    },
    twitch: {
      id: String,
      username: String,
      accessToken: { type: String, select: false }
    }
  },

  // ========== STATUS ==========
  isVerified: { type: Boolean, default: false },
  isBanned: { type: Boolean, default: false },
  banReason: String,
  emailVerifiedAt: Date,
  
  // ========== METADATA ==========
  lastLogin: Date,
  loginCount: { type: Number, default: 0 },
  ipAddress: String,
  userAgent: String

}, {
  timestamps: true,
  toJSON: { virtuals: true, getters: true },
  toObject: { virtuals: true, getters: true }
});

// ========== INDEXES ==========
userSchema.index({ email: 1, username: 1 });
userSchema.index({ createdAt: -1 });
userSchema.index({ plan: 1, subscriptionStatus: 1 });

// ========== VIRTUALS ==========
userSchema.virtual('planLimits').get(function() {
  return PLAN_LIMITS[this.plan] || PLAN_LIMITS.free;
});

userSchema.virtual('hasKickConnected').get(function() {
  return !!this.kickId;
});

userSchema.virtual('voicesRemaining').get(function() {
  const limit = this.planLimits.voices;
  if (limit === Infinity) return Infinity;
  return Math.max(0, limit - this.voicesCreatedThisMonth);
});

userSchema.virtual('isPro').get(function() {
  return this.plan !== PLANS.FREE;
});

// ========== HOOKS ==========
// Hash password antes de guardar
userSchema.pre('save', async function(next) {
  if (!this.isModified('passwordHash')) return next();
  if (!this.passwordHash) return next();
  
  try {
    const salt = await bcrypt.genSalt(12);
    this.passwordHash = await bcrypt.hash(this.passwordHash, salt);
    next();
  } catch (err) {
    next(err);
  }
});

// Auto-generar displayName si no existe
userSchema.pre('save', function(next) {
  if (!this.displayName && this.username) {
    this.displayName = this.username;
  }
  next();
});

// ========== METHODS ==========
userSchema.methods.comparePassword = async function(candidatePassword) {
  if (!this.passwordHash) return false;
  return bcrypt.compare(candidatePassword, this.passwordHash);
};

userSchema.methods.incrementLogin = async function(ipAddress, userAgent) {
  this.lastLogin = new Date();
  this.loginCount = (this.loginCount || 0) + 1;
  if (ipAddress) this.ipAddress = ipAddress;
  if (userAgent) this.userAgent = userAgent;
  return this.save();
};

userSchema.methods.canCreateVoice = function() {
  return this.voicesRemaining > 0;
};

userSchema.methods.incrementVoiceCount = async function() {
  this.voicesCreatedThisMonth += 1;
  return this.save();
};

userSchema.methods.resetMonthlyUsage = async function() {
  this.voicesCreatedThisMonth = 0;
  this.messagesThisMonth = 0;
  this.lastUsageResetAt = new Date();
  return this.save();
};

userSchema.methods.toSafeJSON = function() {
  const obj = this.toObject({ virtuals: true });
  delete obj.passwordHash;
  delete obj.kickAccessToken;
  delete obj.kickRefreshToken;
  delete obj.__v;
  if (obj.connectedAccounts) {
    if (obj.connectedAccounts.discord) delete obj.connectedAccounts.discord.accessToken;
    if (obj.connectedAccounts.twitch) delete obj.connectedAccounts.twitch.accessToken;
  }
  return obj;
};

// ========== STATICS ==========
userSchema.statics.findByEmail = function(email) {
  return this.findOne({ email: email.toLowerCase() });
};

userSchema.statics.findByKickId = function(kickId) {
  return this.findOne({ kickId });
};

module.exports = mongoose.model('User', userSchema);
