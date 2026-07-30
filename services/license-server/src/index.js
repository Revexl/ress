require('dotenv').config();

const http = require('http');
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const { ensureKeys } = require('./crypto/keygen');
const { startScheduler } = require('./services/scheduler');
const { bootstrapFirstAdmin } = require('./services/bootstrap');
const routes = require('./routes');
const logger = require('./services/logger');

const PORT = parseInt(process.env.LICENSE_SERVER_PORT, 10) || 5001;
const MONGODB_URI = process.env.LICENSE_SERVER_MONGODB_URI || 'mongodb://localhost:27017/ancorh-licenses';

const app = express();

// ─── Middleware ───────────────────────────────────────────────
app.use(helmet());
app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

// Request logging
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    logger.info(`${req.method} ${req.originalUrl} ${res.statusCode} ${duration}ms`);
  });
  next();
});

// ─── Routes ──────────────────────────────────────────────────
app.use('/api', routes);

// Root endpoint
app.get('/', (req, res) => {
  res.json({
    name: 'Revexl License Server',
    version: '1.0.0',
    status: 'running',
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Endpoint not found.' });
});

// Global error handler
app.use((err, req, res, _next) => {
  logger.error(`Unhandled error: ${err.message}`, { stack: err.stack });
  res.status(500).json({ error: 'Internal server error.' });
});

// ─── Startup ─────────────────────────────────────────────────
async function start() {
  try {
    // Connect to MongoDB
    await mongoose.connect(MONGODB_URI);
    logger.info('Connected to MongoDB.');

    // Generate RSA keys if needed
    ensureKeys();

    // One-time migration: create bootstrap superadmin from .env if users
    // collection is empty. Idempotent on subsequent boots.
    await bootstrapFirstAdmin();

    // Start scheduled tasks
    startScheduler();

    // Start HTTP server
    const server = app.listen(PORT, () => {
      logger.info('════════════════════════════════════════════════');
      logger.info(` Revexl License Server v1.0.0`);
      logger.info(` Port: ${PORT}`);
      logger.info(` MongoDB: Connected`);
      logger.info(` Environment: ${process.env.NODE_ENV || 'development'}`);
      logger.info('════════════════════════════════════════════════');
    });

    // Graceful shutdown
    const shutdown = async (signal) => {
      logger.info(`${signal} received. Shutting down gracefully...`);
      server.close(async () => {
        await mongoose.connection.close();
        logger.info('MongoDB connection closed.');
        process.exit(0);
      });

      // Force exit after 10 seconds
      setTimeout(() => {
        logger.error('Forced shutdown after timeout.');
        process.exit(1);
      }, 10000);
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  } catch (err) {
    logger.error(`Startup failed: ${err.message}`);
    process.exit(1);
  }
}

start();

module.exports = app;
