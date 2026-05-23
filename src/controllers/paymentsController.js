const User = require('../models/User');
const Subscription = require('../models/Subscription');
const stripeService = require('../services/stripeService');
const emailService = require('../services/emailService');
const {
  asyncHandler,
  sendSuccess,
  NotFoundError,
  ForbiddenError,
  ValidationError
} = require('../utils/helpers');
const { PLANS, PLAN_LIMITS } = require('../config/constants');
const logger = require('../utils/logger');
const express = require('express');

/**
 * GET /payments/plans - Listar planes disponibles
 */
const getPlans = asyncHandler(async (req, res) => {
  const plans = Object.entries(PLAN_LIMITS).map(([id, config]) => ({
    id,
    name: id === PLANS.FREE ? 'Free' : 
          id === PLANS.PRO_VOICES ? 'Pro Voces' : 'Pro Design',
    price: config.price,
    currency: 'USD',
    interval: id === PLANS.PRO_DESIGN ? 'year' : 'month',
    features: {
      voices: config.voices === Infinity ? 'Ilimitadas' : config.voices,
      ttsPerDay: config.ttsPerDay === Infinity ? 'Ilimitado' : config.ttsPerDay,
      maxAudioDuration: `${config.maxAudioDuration}s`,
      voiceCloning: config.voiceCloning,
      customVoices: config.customVoices,
      priority: config.priority,
      ...(config.designPanel && { designPanel: true, overlayTemplates: config.overlayTemplates })
    },
    stripePriceId: config.stripePriceId,
    popular: id === PLANS.PRO_VOICES
  }));

  return sendSuccess(res, { plans });
});

/**
 * POST /payments/checkout - Crear sesión de checkout
 */
const createCheckout = asyncHandler(async (req, res) => {
  const { planId, successUrl, cancelUrl } = req.body;

  if (![PLANS.PRO_VOICES, PLANS.PRO_DESIGN].includes(planId)) {
    throw new ValidationError('Invalid plan');
  }

  if (req.user.plan === planId) {
    throw new ValidationError('You are already on this plan');
  }

  const session = await stripeService.createCheckoutSession(
    req.user,
    planId,
    successUrl,
    cancelUrl
  );

  return sendSuccess(res, session);
});

/**
 * POST /payments/subscribe - Crear subscription directa (con PM ID)
 */
const subscribe = asyncHandler(async (req, res) => {
  const { planId, paymentMethodId } = req.body;

  if (![PLANS.PRO_VOICES, PLANS.PRO_DESIGN].includes(planId)) {
    throw new ValidationError('Invalid plan');
  }

  const result = await stripeService.createSubscription(
    req.user,
    planId,
    paymentMethodId
  );

  return sendSuccess(res, result, 201);
});

/**
 * GET /payments/subscription - Mi subscription actual
 */
const getSubscription = asyncHandler(async (req, res) => {
  const subscription = await Subscription.findOne({
    userId: req.user._id,
    status: { $in: ['active', 'trialing', 'past_due'] }
  }).sort({ createdAt: -1 });

  return sendSuccess(res, {
    subscription: subscription || null,
    plan: req.user.plan,
    isPro: req.user.isPro
  });
});

/**
 * PUT /payments/subscription - Cambiar plan
 */
const changePlan = asyncHandler(async (req, res) => {
  const { newPlanId } = req.body;

  const subscription = await Subscription.findOne({
    userId: req.user._id,
    status: { $in: ['active', 'trialing'] }
  });

  if (!subscription) {
    throw new NotFoundError('No active subscription');
  }

  await stripeService.changePlan(subscription.stripeSubscriptionId, newPlanId);
  
  return sendSuccess(res, { message: 'Plan change scheduled' });
});

/**
 * POST /payments/cancel - Cancelar subscription (al final del periodo)
 */
const cancel = asyncHandler(async (req, res) => {
  const subscription = await Subscription.findOne({
    userId: req.user._id,
    status: { $in: ['active', 'trialing'] }
  });

  if (!subscription) {
    throw new NotFoundError('No active subscription');
  }

  await stripeService.cancelSubscription(subscription.stripeSubscriptionId, true);
  
  subscription.cancelAtPeriodEnd = true;
  await subscription.save();

  return sendSuccess(res, { 
    message: 'Subscription will be canceled at the end of the current period',
    endsAt: subscription.currentPeriodEnd
  });
});

/**
 * POST /payments/reactivate - Reactivar subscription cancelada
 */
const reactivate = asyncHandler(async (req, res) => {
  const subscription = await Subscription.findOne({
    userId: req.user._id,
    status: 'active',
    cancelAtPeriodEnd: true
  });

  if (!subscription) {
    throw new NotFoundError('No canceled subscription found');
  }

  await stripeService.reactivateSubscription(subscription.stripeSubscriptionId);
  
  subscription.cancelAtPeriodEnd = false;
  subscription.cancelAt = null;
  await subscription.save();

  return sendSuccess(res, { message: 'Subscription reactivated' });
});

/**
 * GET /payments/invoices - Listar invoices
 */
const getInvoices = asyncHandler(async (req, res) => {
  if (!req.user.stripeCustomerId) {
    return sendSuccess(res, { invoices: [] });
  }

  const invoices = await stripeService.listInvoices(req.user.stripeCustomerId);
  return sendSuccess(res, { invoices });
});

/**
 * GET /payments/portal - Crear portal de billing de Stripe
 */
const getPortalUrl = asyncHandler(async (req, res) => {
  if (!req.user.stripeCustomerId) {
    throw new ValidationError('No payment account found');
  }

  const session = await stripeService.createPortalSession(
    req.user.stripeCustomerId,
    `${process.env.FRONTEND_URL}/settings`
  );

  return sendSuccess(res, { url: session.url });
});

/**
 * POST /payments/webhook - Stripe webhook (sin auth)
 * IMPORTANTE: req.body debe ser raw buffer, no parsed JSON
 */
const webhook = asyncHandler(async (req, res) => {
  const signature = req.headers['stripe-signature'];
  
  let event;
  try {
    event = stripeService.verifyWebhookSignature(req.body, signature);
  } catch (err) {
    logger.error('Webhook signature failed:', err.message);
    return res.status(400).json({ error: 'Invalid signature' });
  }

  logger.info({ eventType: event.type, eventId: event.id }, 'Stripe webhook received');

  try {
    switch (event.type) {
      case 'customer.subscription.created':
      case 'customer.subscription.updated': {
        await handleSubscriptionChange(event.data.object);
        break;
      }

      case 'customer.subscription.deleted': {
        await handleSubscriptionDeleted(event.data.object);
        break;
      }

      case 'invoice.payment_succeeded': {
        await handlePaymentSucceeded(event.data.object);
        break;
      }

      case 'invoice.payment_failed': {
        await handlePaymentFailed(event.data.object);
        break;
      }

      case 'checkout.session.completed': {
        await handleCheckoutCompleted(event.data.object);
        break;
      }

      default:
        logger.debug(`Unhandled webhook type: ${event.type}`);
    }
  } catch (err) {
    logger.error('Webhook handler failed:', err);
    return res.status(500).json({ error: 'Webhook handler failed' });
  }

  return res.json({ received: true });
});

// ========== WEBHOOK HANDLERS ==========

async function handleSubscriptionChange(stripeSubscription) {
  const userId = stripeSubscription.metadata?.userId;
  const planId = stripeSubscription.metadata?.plan;

  if (!userId) {
    logger.warn('Subscription without userId metadata');
    return;
  }

  let subscription = await Subscription.findOne({
    stripeSubscriptionId: stripeSubscription.id
  });

  if (!subscription) {
    subscription = new Subscription({
      userId,
      stripeSubscriptionId: stripeSubscription.id,
      stripeCustomerId: stripeSubscription.customer
    });
  }

  subscription.plan = planId || subscription.plan;
  subscription.status = stripeSubscription.status;
  subscription.stripePriceId = stripeSubscription.items.data[0]?.price.id;
  subscription.currentPeriodStart = new Date(stripeSubscription.current_period_start * 1000);
  subscription.currentPeriodEnd = new Date(stripeSubscription.current_period_end * 1000);
  subscription.cancelAtPeriodEnd = stripeSubscription.cancel_at_period_end;
  subscription.amount = stripeSubscription.items.data[0]?.price.unit_amount;
  subscription.currency = stripeSubscription.currency;
  subscription.interval = stripeSubscription.items.data[0]?.price.recurring?.interval;
  
  if (stripeSubscription.trial_end) {
    subscription.trialEnd = new Date(stripeSubscription.trial_end * 1000);
  }

  await subscription.save();

  // Actualizar plan del user
  const user = await User.findById(userId);
  if (user) {
    if (['active', 'trialing'].includes(stripeSubscription.status)) {
      user.plan = planId;
      // Reset usage limits al subir
      await user.resetMonthlyUsage();
    } else if (['canceled', 'unpaid', 'past_due'].includes(stripeSubscription.status)) {
      // Downgrade a free
      user.plan = PLANS.FREE;
    }
    user.subscriptionId = stripeSubscription.id;
    user.subscriptionStatus = stripeSubscription.status;
    await user.save();

    // Email de confirmación
    if (stripeSubscription.status === 'active' && planId) {
      emailService.sendSubscriptionConfirmation(user, planId).catch(() => {});
    }
  }

  logger.info({ userId, plan: planId, status: stripeSubscription.status }, 'Subscription updated');
}

async function handleSubscriptionDeleted(stripeSubscription) {
  const subscription = await Subscription.findOne({
    stripeSubscriptionId: stripeSubscription.id
  });

  if (subscription) {
    subscription.status = 'canceled';
    subscription.canceledAt = new Date();
    subscription.endedAt = new Date();
    await subscription.save();

    const user = await User.findById(subscription.userId);
    if (user) {
      user.plan = PLANS.FREE;
      user.subscriptionStatus = 'canceled';
      await user.save();
    }
  }

  logger.info({ subscriptionId: stripeSubscription.id }, 'Subscription deleted');
}

async function handlePaymentSucceeded(invoice) {
  const subscription = await Subscription.findOne({
    stripeSubscriptionId: invoice.subscription
  });

  if (subscription) {
    await subscription.addInvoice({
      invoiceId: invoice.id,
      amount: invoice.amount_paid,
      status: 'paid',
      paidAt: new Date(invoice.status_transitions.paid_at * 1000),
      pdfUrl: invoice.invoice_pdf
    });
  }
}

async function handlePaymentFailed(invoice) {
  const subscription = await Subscription.findOne({
    stripeSubscriptionId: invoice.subscription
  });

  if (subscription) {
    subscription.status = 'past_due';
    await subscription.save();

    const user = await User.findById(subscription.userId);
    if (user) {
      logger.warn({ userId: user._id }, 'Payment failed');
      // TODO: Email notificando al user
    }
  }
}

async function handleCheckoutCompleted(session) {
  logger.info({ sessionId: session.id }, 'Checkout completed');
  // El subscription.created event manejará la actualización
}

module.exports = {
  getPlans,
  createCheckout,
  subscribe,
  getSubscription,
  changePlan,
  cancel,
  reactivate,
  getInvoices,
  getPortalUrl,
  webhook
};
