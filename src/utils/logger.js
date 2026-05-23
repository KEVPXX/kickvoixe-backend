const pino = require('pino');

const isDev = process.env.NODE_ENV !== 'production';

const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  ...(isDev && {
    transport: {
      target: 'pino-pretty',
      options: {
        colorize: true,
        translateTime: 'SYS:HH:MM:ss',
        ignore: 'pid,hostname'
      }
    }
  }),
  base: {
    env: process.env.NODE_ENV,
    service: 'kickvoixe-api'
  },
  timestamp: pino.stdTimeFunctions.isoTime,
  formatters: {
    level: (label) => ({ level: label })
  }
});

// Helper para HTTP requests
logger.request = (req, res, duration) => {
  const log = {
    method: req.method,
    url: req.url,
    status: res.statusCode,
    duration: `${duration}ms`,
    ip: req.ip,
    ua: req.headers['user-agent']
  };

  if (res.statusCode >= 500) logger.error(log, 'HTTP request');
  else if (res.statusCode >= 400) logger.warn(log, 'HTTP request');
  else logger.info(log, 'HTTP request');
};

module.exports = logger;
