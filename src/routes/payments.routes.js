const express = require('express');
const paymentsController = require('../controllers/paymentsController');
const { authMiddleware } = require('../middleware/auth');
const { validateSubscribe } = require('../middleware/validation');

const router = express.Router();

// Public
router.get('/plans', paymentsController.getPlans);

// Webhook - REQUIERE raw body (no JSON parser)
// IMPORTANT: Esta ruta debe configurarse con raw body parser en server.js
router.post('/webhook',
  express.raw({ type: 'application/json' }),
  paymentsController.webhook
);

// Protected
router.post('/checkout', authMiddleware, paymentsController.createCheckout);
router.post('/subscribe', authMiddleware, validateSubscribe, paymentsController.subscribe);
router.get('/subscription', authMiddleware, paymentsController.getSubscription);
router.put('/subscription', authMiddleware, paymentsController.changePlan);
router.post('/cancel', authMiddleware, paymentsController.cancel);
router.post('/reactivate', authMiddleware, paymentsController.reactivate);
router.get('/invoices', authMiddleware, paymentsController.getInvoices);
router.get('/portal', authMiddleware, paymentsController.getPortalUrl);

module.exports = router;
