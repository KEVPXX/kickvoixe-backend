const Stripe = require('stripe');
const { PLAN_LIMITS } = require('../config/constants');
const logger = require('../utils/logger');

const stripe = Stripe(process.env.STRIPE_SECRET_KEY, {
  apiVersion: '2023-10-16',
  typescript: false
});

/**
 * Crea un customer en Stripe si no existe
 */
const getOrCreateCustomer = async (user) => {
  if (user.stripeCustomerId) {
    try {
      const customer = await stripe.customers.retrieve(user.stripeCustomerId);
      if (!customer.deleted) return customer;
    } catch (err) {
      logger.warn('Customer retrieve failed, creating new one');
    }
  }

  const customer = await stripe.customers.create({
    email: user.email,
    name: user.displayName || user.username,
    metadata: {
      userId: user._id.toString(),
      username: user.username
    }
  });

  // Actualizar user con stripeCustomerId
  user.stripeCustomerId = customer.id;
  await user.save();

  return customer;
};

/**
 * Crea una sesión de Checkout para subscribirse
 */
const createCheckoutSession = async (user, planId, successUrl, cancelUrl) => {
  const customer = await getOrCreateCustomer(user);
  const planConfig = PLAN_LIMITS[planId];
  
  if (!planConfig || !planConfig.stripePriceId) {
    throw new Error(`Invalid plan: ${planId}`);
  }

  const session = await stripe.checkout.sessions.create({
    customer: customer.id,
    payment_method_types: ['card'],
    mode: 'subscription',
    line_items: [{
      price: planConfig.stripePriceId,
      quantity: 1
    }],
    success_url: successUrl || `${process.env.FRONTEND_URL}/dashboard?upgrade=success`,
    cancel_url: cancelUrl || `${process.env.FRONTEND_URL}/pricing?upgrade=cancel`,
    metadata: {
      userId: user._id.toString(),
      plan: planId
    },
    subscription_data: {
      trial_period_days: 7, // 7 días gratis
      metadata: {
        userId: user._id.toString(),
        plan: planId
      }
    }
  });

  return {
    sessionId: session.id,
    url: session.url,
    customerId: customer.id
  };
};

/**
 * Crea una subscription directa (con Payment Method ya configurado)
 */
const createSubscription = async (user, planId, paymentMethodId) => {
  const customer = await getOrCreateCustomer(user);
  const planConfig = PLAN_LIMITS[planId];

  // Adjuntar payment method al customer
  await stripe.paymentMethods.attach(paymentMethodId, { customer: customer.id });
  
  await stripe.customers.update(customer.id, {
    invoice_settings: { default_payment_method: paymentMethodId }
  });

  const subscription = await stripe.subscriptions.create({
    customer: customer.id,
    items: [{ price: planConfig.stripePriceId }],
    payment_behavior: 'default_incomplete',
    payment_settings: {
      save_default_payment_method: 'on_subscription'
    },
    expand: ['latest_invoice.payment_intent'],
    metadata: {
      userId: user._id.toString(),
      plan: planId
    }
  });

  return {
    subscriptionId: subscription.id,
    clientSecret: subscription.latest_invoice?.payment_intent?.client_secret,
    status: subscription.status
  };
};

/**
 * Cancela una subscription (al final del periodo)
 */
const cancelSubscription = async (subscriptionId, atPeriodEnd = true) => {
  const subscription = await stripe.subscriptions.update(subscriptionId, {
    cancel_at_period_end: atPeriodEnd
  });

  if (!atPeriodEnd) {
    await stripe.subscriptions.cancel(subscriptionId);
  }

  return subscription;
};

/**
 * Reactiva una subscription cancelada
 */
const reactivateSubscription = async (subscriptionId) => {
  return stripe.subscriptions.update(subscriptionId, {
    cancel_at_period_end: false
  });
};

/**
 * Cambia el plan de una subscription
 */
const changePlan = async (subscriptionId, newPlanId) => {
  const subscription = await stripe.subscriptions.retrieve(subscriptionId);
  const newPriceId = PLAN_LIMITS[newPlanId]?.stripePriceId;
  
  if (!newPriceId) throw new Error('Invalid plan');

  return stripe.subscriptions.update(subscriptionId, {
    items: [{
      id: subscription.items.data[0].id,
      price: newPriceId
    }],
    proration_behavior: 'create_prorations'
  });
};

/**
 * Obtiene una subscription por ID
 */
const getSubscription = async (subscriptionId) => {
  return stripe.subscriptions.retrieve(subscriptionId, {
    expand: ['default_payment_method', 'latest_invoice']
  });
};

/**
 * Lista invoices del customer
 */
const listInvoices = async (customerId, limit = 10) => {
  const invoices = await stripe.invoices.list({
    customer: customerId,
    limit
  });
  return invoices.data;
};

/**
 * Crea un portal session para que el user gestione su billing
 */
const createPortalSession = async (customerId, returnUrl) => {
  const session = await stripe.billingPortal.sessions.create({
    customer: customerId,
    return_url: returnUrl || `${process.env.FRONTEND_URL}/settings`
  });
  return session;
};

/**
 * Verifica firma del webhook de Stripe
 */
const verifyWebhookSignature = (payload, signature) => {
  try {
    return stripe.webhooks.constructEvent(
      payload,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET
    );
  } catch (err) {
    logger.error('Stripe webhook signature verification failed:', err.message);
    throw new Error('Invalid webhook signature');
  }
};

module.exports = {
  stripe,
  getOrCreateCustomer,
  createCheckoutSession,
  createSubscription,
  cancelSubscription,
  reactivateSubscription,
  changePlan,
  getSubscription,
  listInvoices,
  createPortalSession,
  verifyWebhookSignature
};
