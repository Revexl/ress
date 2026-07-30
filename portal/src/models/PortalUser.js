'use strict';
/**
 * PortalUser — CRUD + auth helpers over the portal_users table.
 *
 * Every function returns plain objects (no ORM proxies). Callers get
 * `{ id, email, displayName, roles, productAccess, ... }` shaped so it
 * maps 1:1 to what @ress/auth.signPrincipal expects.
 */

const bcrypt = require('bcryptjs');
const db = require('../db');

const BCRYPT_ROUNDS = 10;

function _normalizeEmail(email) {
    return String(email || '').trim().toLowerCase();
}

function _rowToUser(row) {
    if (!row) return null;
    return {
        id:                 row.id,
        email:              row.email,
        displayName:        row.display_name,
        isActive:           row.is_active,
        mustChangePassword: row.must_change_password,
        passwordChangedAt:  row.password_changed_at,
        roles:              row.roles || [],
        productAccess:      row.product_access || [],
        clientId:           row.client_id,
        partnerId:          row.partner_id,
        lastLoginAt:        row.last_login_at,
        createdAt:          row.created_at,
        updatedAt:          row.updated_at,
    };
}

async function findByEmail(email) {
    const r = await db.query(
        'SELECT * FROM portal_users WHERE email_normalized = $1',
        [_normalizeEmail(email)]
    );
    return _rowToUser(r.rows[0]);
}

async function findById(id) {
    const r = await db.query('SELECT * FROM portal_users WHERE id = $1', [id]);
    return _rowToUser(r.rows[0]);
}

async function verifyPassword(email, plaintext) {
    const r = await db.query(
        'SELECT id, password_hash, is_active, must_change_password, password_changed_at FROM portal_users WHERE email_normalized = $1',
        [_normalizeEmail(email)]
    );
    const row = r.rows[0];
    if (!row) return { ok: false, reason: 'not_found' };
    if (!row.is_active) return { ok: false, reason: 'inactive' };
    const match = await bcrypt.compare(String(plaintext || ''), row.password_hash);
    if (!match) return { ok: false, reason: 'bad_password' };
    return {
        ok: true,
        userId: row.id,
        mustChangePassword: row.must_change_password,
    };
}

async function create({ email, password, displayName, roles, productAccess, clientId, partnerId }) {
    const hash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const r = await db.query(
        `INSERT INTO portal_users
           (email, email_normalized, password_hash, display_name, roles, product_access, client_id, partner_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING *`,
        [
            email,
            _normalizeEmail(email),
            hash,
            displayName || null,
            roles || [],
            JSON.stringify(productAccess || []),
            clientId || null,
            partnerId || null,
        ]
    );
    return _rowToUser(r.rows[0]);
}

async function markLogin(userId, ip) {
    await db.query(
        'UPDATE portal_users SET last_login_at = NOW(), last_login_ip = $2, updated_at = NOW() WHERE id = $1',
        [userId, ip || null]
    );
}

async function countUsers() {
    const r = await db.query('SELECT COUNT(*)::int AS n FROM portal_users');
    return r.rows[0].n;
}

module.exports = {
    findByEmail,
    findById,
    verifyPassword,
    create,
    markLogin,
    countUsers,
    _normalizeEmail,
};
