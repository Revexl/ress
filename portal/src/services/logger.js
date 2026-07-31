'use strict';
/**
 * Portal logger — winston stream + @ress/audit sink.
 *
 * Same pattern as the ELS logger (see services/license-server/src/
 * services/logger.js): audit events land as single-line JSON prefixed
 * `audit:` in the app log. P4 adds a Postgres sink writing to
 * audit_events on top.
 */

const winston = require('winston');
const audit = require('@ress/audit');
const db = require('../db');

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

// Two sinks fan-out at every audit.write() call:
//   1. Winston stream — always on, so logs remain the last-resort record
//      of what happened even if Postgres is down.
//   2. Postgres — writes to ress_portal.audit_events. Shared across
//      services so a single SELECT answers "who touched X."
audit.addSink({
    async write(event) { logger.info(`audit: ${JSON.stringify(event)}`); },
});
audit.addSink(audit.pgSink(db));

module.exports = logger;
