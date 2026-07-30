'use strict';
/**
 * Migration runner — tracks applied migrations in a schema_migrations
 * table and runs any un-applied .sql files in migrations/ in name order.
 *
 * Migrations are pure SQL, numbered `NNN_description.sql`. No down
 * migrations, no rollback — every schema change is forward-only and
 * squashable. If a migration needs to undo something a prior one did,
 * write a new numbered migration that does the undo.
 *
 * Usage: `npm run migrate` (from portal/) or `node src/db/migrate.js`
 */

const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '..', '..', '.env') });
require('dotenv').config({ path: path.resolve(__dirname, '..', '..', '..', '.env') });
const db = require('./index');

const MIGRATIONS_DIR = path.join(__dirname, 'migrations');

async function ensureTable() {
    await db.query(`
        CREATE TABLE IF NOT EXISTS schema_migrations (
            name         TEXT PRIMARY KEY,
            applied_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
    `);
}

async function applied() {
    const r = await db.query('SELECT name FROM schema_migrations');
    return new Set(r.rows.map(x => x.name));
}

function pending(alreadyApplied) {
    if (!fs.existsSync(MIGRATIONS_DIR)) return [];
    return fs.readdirSync(MIGRATIONS_DIR)
        .filter(f => f.endsWith('.sql'))
        .sort()
        .filter(f => !alreadyApplied.has(f));
}

async function run() {
    try {
        console.log(`[migrate] connecting to ${db._config.host}:${db._config.port}/${db._config.database}`);
        await db.ping();
        await ensureTable();
        const done = await applied();
        const todo = pending(done);
        if (todo.length === 0) {
            console.log('[migrate] up to date');
            return;
        }
        for (const file of todo) {
            const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf-8');
            console.log(`[migrate] applying ${file}`);
            const client = await db.getClient();
            try {
                await client.query('BEGIN');
                await client.query(sql);
                await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
                await client.query('COMMIT');
                console.log(`[migrate]   ✓ ${file}`);
            } catch (err) {
                await client.query('ROLLBACK');
                console.error(`[migrate]   ✗ ${file}: ${err.message}`);
                throw err;
            } finally {
                client.release();
            }
        }
        console.log(`[migrate] applied ${todo.length} migration(s)`);
    } finally {
        await db.close();
    }
}

if (require.main === module) {
    run().catch((err) => { console.error(err); process.exit(1); });
}

module.exports = { run };
