const express = require('express');
const usersController = require('../controllers/usersController');
const { authMiddleware, optionalAuth } = require('../middleware/auth');
const { validateProfileUpdate } = require('../middleware/validation');

const router = express.Router();

// Protected routes
router.get('/profile', authMiddleware, usersController.getProfile);
router.put('/profile', authMiddleware, validateProfileUpdate, usersController.updateProfile);
router.put('/settings', authMiddleware, usersController.updateSettings);
router.get('/stats', authMiddleware, usersController.getStats);
router.post('/disconnect/:provider', authMiddleware, usersController.disconnectProvider);
router.delete('/me', authMiddleware, usersController.deleteAccount);

// Public route (al final para no chocar con :userId)
router.get('/:userId', optionalAuth, usersController.getPublicProfile);

module.exports = router;
