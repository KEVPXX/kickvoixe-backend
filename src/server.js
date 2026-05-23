require('dotenv').config();

// Force Node.js to use Google DNS for SRV lookups
const dns = require('dns');
dns.setServers(['8.8.8.8', '8.8.4.4', '1.1.1.1']);



const http = require('http');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');

const { validateEnv } = require('./config/environment');
const connectDB = require('./config/database');
const logger = require('./utils/logger');
const errorHandler = require('./middleware/errorHandler');
const { defaultLimiter } = require('./middleware/rateLimits');
const { initFirebase } = require('./services/storageService');
const { initSocketServer } = require('./websocket/socketHandler');

// Routes
const authRoutes = require('./routes/auth.routes');
const usersRoutes = require('./routes/users.routes');
const voicesRoutes = require('./routes/voices.routes');
const ttsRoutes = require('./routes/tts.routes');
const paymentsRoutes = require('./routes/payments.routes');

// ==================== VALIDATION ====================
validateEnv();

// ==================== APP SETUP ====================
const app = express();
app.set('trust proxy', 1);

// ==================== SECURITY ====================
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false
}));

app.use(cors({
  origin: (origin, callback) => {
    const allowed = process.env.ALLOWED_ORIGINS?.split(',') || [];
    if (!origin || allowed.includes(origin) || process.env.NODE_ENV !== 'production') {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With']
}));

// ==================== MIDDLEWARE ====================
// IMPORTANT: Stripe webhook necesita raw body, ANTES del JSON parser
app.use('/payments/webhook', express.raw({ type: 'application/json' }));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(compression());
app.use(defaultLimiter);

// Request logging
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    logger.request(req, res, Date.now() - start);
  });
  next();
});

// ==================== ROUTES ====================
app.get('/', (req, res) => {
  res.json({
    name: 'KickVoixe API',
    version: '1.0.0',
    status: 'running',
    docs: '/docs'
  });
});

app.get('/health', (req, res) => {
  const mongoose = require('mongoose');
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    memory: {
      rss: Math.round(process.memoryUsage().rss / 1024 / 1024) + 'MB',
      heap: Math.round(process.memoryUsage().heapUsed / 1024 / 1024) + 'MB'
    }
  });
});

app.use('/auth', authRoutes);
app.use('/users', usersRoutes);
app.use('/voices', voicesRoutes);
app.use('/tts', ttsRoutes);
app.use('/payments', paymentsRoutes);

// 404
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: { message: 'Endpoint not found', code: 'NOT_FOUND' }
  });
});

app.use(errorHandler);

// ==================== STARTUP ====================
const startServer = async () => {
  try {
    await connectDB();

    if (process.env.FIREBASE_PROJECT_ID) {
      initFirebase();
    }

    const PORT = process.env.PORT || 3000;
    
    // Crear HTTP server (necesario para Socket.io)
    const httpServer = http.createServer(app);
    
    // Inicializar Socket.io
    const io = initSocketServer(httpServer);
    app.set('io', io); // Acceso desde controllers via req.app.get('io')
    
    const server = httpServer.listen(PORT, () => {
      logger.info(`🚀 KickVoixe API running on port ${PORT}`);
      logger.info(`🔌 WebSocket server initialized`);
      logger.info(`🌍 Environment: ${process.env.NODE_ENV || 'development'}`);
      logger.info(`📅 Started: ${new Date().toISOString()}`);
    });

    const shutdown = async (signal) => {
      logger.info(`${signal} received, starting graceful shutdown`);
      server.close(() => logger.info('HTTP server closed'));
      try {
        const mongoose = require('mongoose');
        await mongoose.connection.close();
        process.exit(0);
      } catch (err) {
        logger.error('Error during shutdown:', err);
        process.exit(1);
      }
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('uncaughtException', (err) => {
      logger.fatal('Uncaught Exception:', err);
      shutdown('UNCAUGHT_EXCEPTION');
    });
    process.on('unhandledRejection', (reason) => {
      logger.error('Unhandled Rejection:', reason);
    });

  } catch (err) {
    logger.error('Failed to start server:', err);
    process.exit(1);
  }
};

startServer();

module.exports = app;

