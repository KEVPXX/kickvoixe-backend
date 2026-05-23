const express = require('express');
const multer = require('multer');
const voicesController = require('../controllers/voicesController');
const { authMiddleware, optionalAuth } = require('../middleware/auth');
const { voiceCreateLimiter } = require('../middleware/rateLimits');
const {
  validateVoiceCreate,
  validateVoiceUpdate,
  validateVoiceId,
  validatePagination,
  validateSearch
} = require('../middleware/validation');

const router = express.Router();

// Configurar Multer para upload de audios en memoria (max 25MB)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 25 * 1024 * 1024,
    files: 1
  },
  fileFilter: (req, file, cb) => {
    const allowedMimes = ['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/ogg', 'audio/m4a', 'audio/x-m4a'];
    if (allowedMimes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only audio files are allowed (MP3, WAV, OGG, M4A)'));
    }
  }
});

// ===== PUBLIC ROUTES (con optional auth) =====
router.get('/catalog', optionalAuth, validatePagination, voicesController.getCatalog);
router.get('/catalog/search', optionalAuth, validatePagination, validateSearch, voicesController.searchCatalog);

// ===== PROTECTED ROUTES =====
router.get('/', authMiddleware, validatePagination, voicesController.getMyVoices);

router.post('/',
  authMiddleware,
  voiceCreateLimiter,
  upload.single('audio'),
  validateVoiceCreate,
  voicesController.createVoice
);

// Operations on specific voice
router.get('/:id', optionalAuth, validateVoiceId, voicesController.getVoice);
router.get('/:id/status', authMiddleware, validateVoiceId, voicesController.getTrainingStatus);
router.put('/:id', authMiddleware, validateVoiceUpdate, voicesController.updateVoice);
router.delete('/:id', authMiddleware, validateVoiceId, voicesController.deleteVoice);
router.post('/:id/publish', authMiddleware, validateVoiceId, voicesController.publishVoice);
router.post('/:id/like', authMiddleware, validateVoiceId, voicesController.likeVoice);

module.exports = router;
