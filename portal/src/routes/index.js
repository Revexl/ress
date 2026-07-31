'use strict';
/**
 * Portal routes — mount everything the API exposes.
 *
 *   POST /api/auth/login        — issue a RESS JWT
 *   GET  /api/auth/me           — current principal (rehydrated)
 *   GET  /api/products          — the product registry (for the dashboard tiles)
 *   GET  /api/sso/handoff/:p    — mint scoped token + redirect
 *   GET  /api/health            — liveness
 */

const express = require('express');
const rateLimit = require('express-rate-limit');
const { requireAuth } = require('@ress/auth');
const products = require('@ress/products');
const authCtrl = require('../controllers/auth');
const ssoCtrl = require('../controllers/sso');
const adminCtrl = require('../controllers/admin');

const router = express.Router();

// Login is the only unauthenticated public endpoint. Rate-limit hard —
// 20 attempts per IP per 15 min. Legit users don't hit that; brute-force
// attempts do.
const loginLimiter = rateLimit({
    windowMs: 15 * 60_000,
    limit: 20,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
});

router.get('/health', (req, res) => res.json({ ok: true, service: 'portal' }));

router.post('/auth/login', loginLimiter, authCtrl.login);

// Everything below requires a valid RESS JWT.
router.get('/auth/me',            requireAuth, authCtrl.me);
router.get('/products',           requireAuth, (req, res) => {
    // Filter the registry down to what the caller has access to. Portal
    // admins see everything; product-scoped users see just theirs.
    const accessible = new Set((req.principal.products || []));
    const all = products.list();
    const visible = req.principal.roles?.includes('admin')
        ? all
        : all.filter(p => accessible.has(p.key));
    res.json({ products: visible });
});
router.get('/sso/handoff/:product', requireAuth, ssoCtrl.handoff);

// Admin surfaces (P4.5). Endpoint-level admin check inside each controller.
router.get('/admin/audit-events', requireAuth, adminCtrl.listAuditEvents);

module.exports = router;
