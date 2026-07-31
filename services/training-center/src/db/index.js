'use strict';
/**
 * RTP DB pool — same shape as Portal's db/index.js so a future
 * `@ress/db` package can absorb both without behavioral change.
 */

const { Pool } = require('pg');

const _cfg = {
    host:     process.env.POSTGRES_HOST     || 'localhost',
    port:     Number(process.env.POSTGRES_PORT) || 5433,
    user:     process.env.POSTGRES_USER     || 'ress_dev',
    password: process.env.POSTGRES_PASSWORD || 'ress_dev_pw',
    database: process.env.TRAINING_DB       || 'ress_training',
    max: 10,
    idleTimeoutMillis: 30_000,
};

const pool = new Pool(_cfg);
pool.on('error', (err) => process.stderr.write(`[rtp/db] pool error: ${err.message}\n`));

async function query(sql, params) { return pool.query(sql, params); }
async function getClient() { return pool.connect(); }
async function ping()  { const r = await query('SELECT 1 AS ok'); return r.rows[0].ok === 1; }
async function close() { await pool.end(); }

module.exports = { query, getClient, ping, close, _config: _cfg };
