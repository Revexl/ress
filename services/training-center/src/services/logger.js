'use strict';
const winston = require('winston');
const audit = require('@ress/audit');

const logger = winston.createLogger({
    level: process.env.LOG_LEVEL || 'info',
    format: winston.format.combine(
        winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
        winston.format.errors({ stack: true }),
        winston.format.printf(({ timestamp, level, message, stack }) => {
            return stack
                ? `${timestamp} [${level.toUpperCase()}] ${message}\n${stack}`
                : `${timestamp} [${level.toUpperCase()}] ${message}`;
        })
    ),
    transports: [ new winston.transports.Console() ],
});

audit.addSink({
    async write(event) {
        logger.info(`audit: ${JSON.stringify(event)}`);
    },
});

module.exports = logger;
