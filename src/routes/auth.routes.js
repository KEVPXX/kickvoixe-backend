const express = require('express');
const authController = require('../controllers/authController');
const { authMiddleware } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimits');
const {
  validateSignup,
  validateLogin,
  validatePasswordReset
} = require('../middleware/validation');

const router = express.Router();

// Public routes con rate limiting
router.post('/signup', authLimiter, validateSignup, authController.signup);
router.post('/login', authLimiter, validateLogin, authController.login);
router.post('/refresh', authController.refresh);
router.post('/logout', authController.logout);
router.post('/forgot-password', authLimiter, validatePasswordReset, authController.forgotPassword);
router.post('/reset-password', authLimiter, authController.resetPassword);

// Kick OAuth
router.get('/kick/authorize', authController.kickAuthorize);
router.get('/kick/callback', authController.kickCallback);

// Protected
router.get('/me', authMiddleware, authController.me);

module.exports = router;
