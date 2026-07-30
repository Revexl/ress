/**
 * bootstrap.js — One-time migration from .env-based admin to DB-based users.
 *
 * On every server startup, checks whether ANY user exists. If not, reads
 * ADMIN_USERNAME + ADMIN_PASSWORD from process.env and creates a single
 * superadmin record with mustChangePassword=true (forcing the operator to
 * pick a real password on first login).
 *
 * After the first user exists, .env credentials are NEVER consulted again.
 * The operator can remove ADMIN_USERNAME / ADMIN_PASSWORD from .env once
 * they've logged in and changed the password.
 *
 * Idempotent — safe to run on every boot.
 */

const User = require('../models/User');
const logger = require('./logger');

async function bootstrapFirstAdmin() {
    try {
        const userCount = await User.countDocuments();
        if (userCount > 0) {
            // Already initialized — env-based credentials are ignored from here on.
            logger.info(`[bootstrap] Users collection has ${userCount} user(s); skipping env bootstrap.`);
            return { skipped: true, reason: 'users_exist' };
        }

        const username = (process.env.ADMIN_USERNAME || '').trim().toLowerCase();
        const password = process.env.ADMIN_PASSWORD || '';

        if (!username || !password) {
            logger.warn('[bootstrap] No users in DB and ADMIN_USERNAME/ADMIN_PASSWORD not set in .env. No initial superadmin will be created. Either set these env vars OR provision a user manually via DB before any operator can log in.');
            return { skipped: true, reason: 'env_not_set' };
        }

        const user = new User({
            username,
            fullName: 'Bootstrap Superadmin',
            role: 'superadmin',
            isActive: true,
            mustChangePassword: true,    // ← decision 5(b): force rotation
            passwordHash: 'placeholder', // overwritten by setPassword() below
        });
        await user.setPassword(password);
        await user.save();

        logger.warn('[bootstrap] ────────────────────────────────────────────────');
        logger.warn(`[bootstrap] Created superadmin: ${username}`);
        logger.warn('[bootstrap] Password sourced from .env ADMIN_PASSWORD.');
        logger.warn('[bootstrap] mustChangePassword=true — you will be forced to pick a new password on first login.');
        logger.warn('[bootstrap] Once you have logged in and rotated the password, REMOVE ADMIN_USERNAME and ADMIN_PASSWORD from .env.');
        logger.warn('[bootstrap] ────────────────────────────────────────────────');

        return { skipped: false, userId: user._id, username };
    } catch (err) {
        logger.error(`[bootstrap] Failed to bootstrap first admin: ${err.message}`, { stack: err.stack });
        return { skipped: true, reason: 'error', error: err.message };
    }
}

module.exports = { bootstrapFirstAdmin };
