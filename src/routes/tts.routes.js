const express = require('express');
const ttsController = require('../controllers/ttsController');
const { authMiddleware } = require('../middleware/auth');
const { ttsLimiter } = require('../middleware/rateLimits');
const {
  validateTtsGenerate,
  validatePagination
} = require('../middleware/validation');

const router = express.Router();

router.post('/generate', authMiddleware, ttsLimiter, validateTtsGenerate, ttsController.generate);
router.post('/stream', authMiddleware, ttsLimiter, validateTtsGenerate, ttsController.generateStream);

router.get('/status/:jobId', authMiddleware, ttsController.getStatus);
router.get('/logs', authMiddleware, validatePagination, ttsController.getLogs);
router.get('/stats', authMiddleware, ttsController.getStats);
router.delete('/logs/:id', authMiddleware, ttsController.deleteLog);

module.exports = router;
