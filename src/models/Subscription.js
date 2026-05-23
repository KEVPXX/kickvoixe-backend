const mongoose = require('mongoose');
const { PLANS } = require('../config/constants');

const subscriptionSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },

  // Stripe
  stripeSubscriptionId: { type: String, unique: true, sparse: true, index: true },
  stripeCustomerId: { type: String, index: true },
  stripePriceId: String,
  stripePaymentMethodId: String,

  // Plan
  plan: {
    type: String,
    enum: Object.values(PLANS),
    required: true,
    index: true
  },
  status: {
    type: String,
    enum: ['active', 'canceled', 'past_due', 'trialing', 'incomplete', 'incomplete_expired', 'unpaid'],
    required: true,
    index: true
  },

  // Periodo
  currentPeriodStart: Date,
  currentPeriodEnd: Date,
  trialStart: Date,
  trialEnd: Date,
  cancelAt: Date,
  canceledAt: Date,
  endedAt: Date,

  // Pricing
  amount: { type: Number, required: true }, // En centavos USD
  currency: { type: String, default: 'usd' },
  interval: { type: String, enum: ['day', 'week', 'month', 'year'] },
  intervalCount: { type: Number, default: 1 },

  // Metadata
  cancelAtPeriodEnd: { type: Boolean, default: false },
  cancellationReason: String,

  // Tracking
  invoiceHistory: [{
    invoiceId: String,
    amount: Number,
    status: String,
    paidAt: Date,
    pdfUrl: String
  }]

}, {
  timestamps: true
});

subscriptionSchema.index({ userId: 1, status: 1 });
subscriptionSchema.index({ currentPeriodEnd: 1, status: 1 });

subscriptionSchema.virtual('isActive').get(function() {
  return ['active', 'trialing'].includes(this.status);
});

subscriptionSchema.virtual('daysUntilRenewal').get(function() {
  if (!this.currentPeriodEnd) return null;
  const diff = this.currentPeriodEnd - new Date();
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
});

subscriptionSchema.methods.addInvoice = function(invoice) {
  this.invoiceHistory.push(invoice);
  if (this.invoiceHistory.length > 100) {
    this.invoiceHistory = this.invoiceHistory.slice(-100); // Keep last 100
  }
  return this.save();
};

module.exports = mongoose.model('Subscription', subscriptionSchema);
