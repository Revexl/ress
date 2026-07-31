'use strict';
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '..', '..', '..', '.env') });
require('dotenv').config({ path: path.resolve(__dirname, '..', '..', '..', '..', '.env') });

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');

const logger = require('./services/logger');
const db = require('./db');
const routes = require('./routes');

const PORT = Number(process.env.TRAINING_PORT) || 5002;

const app = express();

app.use(helmet());
app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

app.use((req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
        logger.info(`${req.method} ${req.originalUrl} ${res.statusCode} ${Date.now() - start}ms`);
    });
    next();
});

app.use('/api', routes);

app.get('/', (req, res) => {
    res.json({ name: 'Revexl Training Center', version: '0.0.0', status: 'running' });
});

app.use((req, res) => res.status(404).json({ error: 'Endpoint not found.' }));

app.use((err, req, res, _next) => {
    logger.error(`unhandled: ${err.message}`, { stack: err.stack });
    res.status(500).json({ error: 'Internal server error.' });
});

async function start() {
    try {
        await db.ping();
        logger.info(`Connected to Postgres ${db._config.host}:${db._config.port}/${db._config.database}`);

        const server = app.listen(PORT, () => {
            logger.info('════════════════════════════════════════════════');
            logger.info(' Revexl Training Center v0.0.0');
            logger.info(` Port: ${PORT}`);
            logger.info(` Postgres: Connected`);
            logger.info(` Environment: ${process.env.NODE_ENV || 'development'}`);
            logger.info('════════════════════════════════════════════════');
        });

        const shutdown = async (signal) => {
            logger.info(`${signal} received. Shutting down…`);
            server.close(async () => {
                await db.close();
                process.exit(0);
            });
            setTimeout(() => process.exit(1), 10_000).unref();
        };
        process.on('SIGINT',  () => shutdown('SIGINT'));
        process.on('SIGTERM', () => shutdown('SIGTERM'));
    } catch (err) {
        logger.error(`startup failed: ${err.message}`);
        process.exit(1);
    }
}

if (require.main === module) start();
module.exports = app;
