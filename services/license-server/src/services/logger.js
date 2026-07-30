const winston = require('winston');
const { addSink } = require('@ress/audit');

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
  transports: [
    new winston.transports.Console(),
    new winston.transports.File({
      filename: 'logs/error.log',
      level: 'error',
      maxsize: 5242880,
      maxFiles: 5,
    }),
    new winston.transports.File({
      filename: 'logs/combined.log',
      maxsize: 5242880,
      maxFiles: 5,
    }),
  ],
});

// P1: wire ELS as a sink for @ress/audit. Every audit event fired by ELS
// (or any code path that calls `require('@ress/audit').write(...)`) is
// stamped with service='els' and lands in the winston stream — same
// files, same rotation as the app logs. P4 adds a Postgres sink on top;
// this one stays for local visibility and the "logs are always the last
// resort" property.
addSink({
    async write(event) {
        // A single-line JSON tag keeps grep + jq usable without a schema
        // parser. `audit:` prefix mirrors what the console sink emits.
        logger.info(`audit: ${JSON.stringify(event)}`);
    },
});

module.exports = logger;
