'use strict';
/**
 * Portal DB — pg pool + query helper.
 *
 * One shared pool per process. Config from env; sensible defaults for
 * local dev. `query(sql, params)` returns the pg Result (rows on
 * `result.rows`). `getClient()` for transactions.
 */

const { Pool } = require('pg');

const _cfg = {
    host:     process.env.POSTGRES_HOST     || 'localhost',
    port:     Number(process.env.POSTGRES_PORT) || 5433,
    user:     process.env.POSTGRES_USER     || 'ress_dev',
    password: process.env.POSTGRES_PASSWORD || 'ress_dev_pw',
    database: process.env.PORTAL_DB         || 'ress_portal',
    // Small pool — Portal is not a hot path; ELS/RTP will size their own.
    max: 10,
    idleTimeoutMillis: 30_000,
};

const pool = new Pool(_cfg);

// Log connection errors to stderr; the process shouldn't die on a
// transient DB blip — pg reconnects.
pool.on('error', (err) => {
    process.stderr.write(`[portal/db] pool error: ${err.message}\n`);
});

async function query(sql, params) {
    return pool.query(sql, params);
}

async function getClient() {
    return pool.connect();
}

async function ping() {
    const r = await query('SELECT 1 AS ok');
    return r.rows[0].ok === 1;
}

async function close() {
    await pool.end();
}

module.exports = { query, getClient, ping, close, _config: _cfg };
