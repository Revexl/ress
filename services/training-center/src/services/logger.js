'use strict';
const winston = require('winston');
const { Pool } = require('pg');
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

// Cross-database pool — RTP owns ress_training, but audit_events lives
// in ress_portal (locked-decision #9 keeps the shared audit table in one
// place so a single SELECT answers 'who touched X across every service').
// Config lifted from RTP's own pool so credentials + host stay in sync;
// only the database name differs.
const auditPool = new Pool({
    host:     process.env.POSTGRES_HOST     || 'localhost',
    port:     Number(process.env.POSTGRES_PORT) || 5433,
    user:     process.env.POSTGRES_USER     || 'ress_dev',
    password: process.env.POSTGRES_PASSWORD || 'ress_dev_pw',
    database: process.env.AUDIT_DB          || 'ress_portal',
    max: 3,   // small — audit writes are rare and cheap
    idleTimeoutMillis: 60_000,
});
auditPool.on('error', (err) => process.stderr.write(`[rtp/audit-pool] ${err.message}\n`));

audit.addSink({
    async write(event) { logger.info(`audit: ${JSON.stringify(event)}`); },
});
audit.addSink(audit.pgSink(auditPool));

module.exports = logger;
