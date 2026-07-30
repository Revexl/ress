'use strict';
/**
 * bootstrap.js — first-run: create the initial superadmin from env
 * vars if the portal_users table is empty. Idempotent.
 *
 * Mirrors ELS's bootstrapFirstAdmin so operators don't have to touch
 * the DB directly on a fresh install. Set:
 *
 *   ADMIN_EMAIL=admin@revexl.local
 *   ADMIN_PASSWORD=Admin@2026
 *   ADMIN_DISPLAY_NAME=Portal Admin
 *
 * If ADMIN_EMAIL/ADMIN_PASSWORD aren't set and the table is empty, we
 * log a warning and continue — the operator has to insert a user
 * manually before anyone can log in.
 */

const PortalUser = require('../models/PortalUser');
const logger = require('./logger');

async function bootstrapFirstAdmin() {
    const count = await PortalUser.countUsers();
    if (count > 0) return;

    const email    = process.env.ADMIN_EMAIL;
    const password = process.env.ADMIN_PASSWORD;

    if (!email || !password) {
        logger.warn(
            '[bootstrap] No users in DB and ADMIN_EMAIL/ADMIN_PASSWORD not set. ' +
            'No initial superadmin will be created.'
        );
        return;
    }

    const user = await PortalUser.create({
        email,
        password,
        displayName: process.env.ADMIN_DISPLAY_NAME || 'Portal Admin',
        roles: ['admin'],
        // Give the bootstrap admin access to every product in the
        // registry. Real admins are more scoped than this.
        productAccess: require('@ress/products').list().map(p => ({
            product: p.key,
            roles: ['admin'],
        })),
    });
    logger.info(`[bootstrap] created initial admin: ${user.email}`);
}

module.exports = { bootstrapFirstAdmin };
