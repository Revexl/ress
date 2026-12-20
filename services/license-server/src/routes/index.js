const router = require('express').Router();
const { authenticate, authenticateAdmin, requireAnyRole } = require('../middleware/auth');
const clientsCtrl = require('../controllers/clients');
const licensesCtrl = require('../controllers/licenses');
const validationCtrl = require('../controllers/validation');
const auditCtrl = require('../controllers/audit');
const authCtrl = require('../controllers/auth');
const billingCtrl = require('../controllers/billing');
const signupCtrl = require('../controllers/signup');
const usersCtrl = require('../controllers/users');
const productsCtrl = require('../controllers/products');

// ── Role helpers (named for readability) ─────────────────────────────────────
const adminOrAbove   = requireAnyRole(['superadmin', 'admin']);
const operatorOrAbove = requireAnyRole(['superadmin', 'admin', 'operator']);
const auditorOrAbove = requireAnyRole(['superadmin', 'admin', 'auditor']);
const anyRole        = requireAnyRole(['superadmin', 'admin', 'operator', 'auditor', 'viewer']);
const superadminOnly = requireAnyRole(['superadmin']);

// ─── Public Routes ───────────────────────────────────────────
router.post('/auth/login', authCtrl.login);
router.get('/validate/:key', validationCtrl.validateKey);
router.post('/heartbeat', validationCtrl.receiveHeartbeat);

// ─── Health Check ────────────────────────────────────────────
router.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ─── Stripe Webhook (NO auth — Stripe calls this directly) ──
router.post('/webhooks/stripe', billingCtrl.handleWebhook);

// ─── Self-Service Signup (Public) ────────────────────────────
router.post('/signup', signupCtrl.signup);
router.post('/signup/upgrade', signupCtrl.upgradeTrial);

// ─── Authenticated: any logged-in user ───────────────────────
router.get( '/auth/me',              authenticate, authCtrl.me);
router.post('/auth/change-password', authenticate, authCtrl.changePassword);
router.get( '/users/policy',         authenticate, usersCtrl.policy);

// ─── User Management (superadmin only) ───────────────────────
router.get(    '/users',                       authenticate, adminOrAbove,   usersCtrl.list);
router.get(    '/users/audit',                 authenticate, adminOrAbove,   usersCtrl.listAudit);
router.get(    '/users/:id',                   authenticate, adminOrAbove,   usersCtrl.getById);
router.post(   '/users',                       authenticate, superadminOnly, usersCtrl.create);
router.put(    '/users/:id',                   authenticate, superadminOnly, usersCtrl.update);
router.post(   '/users/:id/reset-password',    authenticate, superadminOnly, usersCtrl.resetPassword);
router.post(   '/users/:id/unlock',            authenticate, superadminOnly, usersCtrl.unlock);
router.delete( '/users/:id',                   authenticate, superadminOnly, usersCtrl.remove);

// ─── Protected: Clients (admin or above can write; auditor+viewer can read) ──
// The product catalog, so the licence wizard stops carrying its own copy of
// the tier names and module lists (which had already drifted from it).
router.get(    '/products',                    authenticate, anyRole,         productsCtrl.listProducts);

router.get(    '/clients',                     authenticate, anyRole,         clientsCtrl.getClients);
router.get(    '/clients/:id',                 authenticate, anyRole,         clientsCtrl.getClientById);
router.post(   '/clients',                     authenticate, operatorOrAbove, clientsCtrl.createClient);
router.put(    '/clients/:id',                 authenticate, operatorOrAbove, clientsCtrl.updateClient);
router.delete( '/clients/:id',                 authenticate, adminOrAbove,    clientsCtrl.archiveClient);

// ─── Protected: Licenses ─────────────────────────────────────
router.get(    '/licenses',                    authenticate, anyRole,         licensesCtrl.getLicenses);
router.get(    '/licenses/:id',                authenticate, anyRole,         licensesCtrl.getLicenseById);
router.get(    '/licenses/:id/history',        authenticate, auditorOrAbove,  licensesCtrl.getLicenseHistory);
router.post(   '/licenses',                    authenticate, operatorOrAbove, licensesCtrl.createLicense);
router.put(    '/licenses/:id',                authenticate, adminOrAbove,    licensesCtrl.updateLicense);
router.post(   '/licenses/:id/regenerate',     authenticate, operatorOrAbove, licensesCtrl.regenerateKey);
router.post(   '/licenses/:id/revoke',         authenticate, adminOrAbove,    licensesCtrl.revokeLicense);
router.post(   '/licenses/:id/reactivate',     authenticate, adminOrAbove,    licensesCtrl.reactivateLicense);
router.post(   '/licenses/:id/export',         authenticate, adminOrAbove,    licensesCtrl.exportOffline);

// ─── Protected: Audit & Compliance ──────────────────────────
router.get('/audit/compliance', authenticate, auditorOrAbove, auditCtrl.getComplianceReport);
router.get('/audit/expiring',   authenticate, auditorOrAbove, auditCtrl.getExpiringLicenses);
router.get('/audit/overdue',    authenticate, auditorOrAbove, auditCtrl.getOverdueClients);
router.get('/audit/usage',      authenticate, auditorOrAbove, auditCtrl.getUsageStats);
router.get('/audit/inactive',   authenticate, auditorOrAbove, auditCtrl.getInactiveClients);
router.get('/audit/violations', authenticate, auditorOrAbove, auditCtrl.getViolations);

// ─── Protected: Heartbeats ──────────────────────────────────
router.get('/heartbeats', authenticate, anyRole, async (req, res) => {
  try {
    const Heartbeat = require('../models/Heartbeat');
    const heartbeats = await Heartbeat.find().sort({ lastSeen: -1 }).limit(100).lean();
    res.json(heartbeats);
  } catch (err) {
    res.json([]);
  }
});

// ─── Protected: Fleet Health ────────────────────────────────
const fleetCtrl = require('../controllers/fleet');
router.get('/fleet/health', authenticate, anyRole, fleetCtrl.getFleetHealth);

// ─── Protected: Revenue (admin or above) ────────────────────
const revenueCtrl = require('../controllers/revenue');
router.get('/revenue/summary', authenticate, adminOrAbove, revenueCtrl.getSummary);
router.get('/revenue/trend',   authenticate, adminOrAbove, revenueCtrl.getTrend);

// ─── Protected: Customer Health ─────────────────────────────
const healthCtrl = require('../controllers/health');
router.get( '/customer-health/scores',     authenticate, auditorOrAbove, healthCtrl.getHealthScores);
router.post('/customer-health/recalculate', authenticate, adminOrAbove,   healthCtrl.recalculate);

// ─── Protected: Billing (admin or above) ────────────────────
router.get('/billing/checkout', authenticate, adminOrAbove, billingCtrl.createCheckout);
router.get('/billing/portal',   authenticate, adminOrAbove, billingCtrl.createPortal);

// ─── Protected: Self-Service Management (admin or above) ────
router.put( '/self-service/:clientId/plan',   authenticate, adminOrAbove, signupCtrl.changePlan);
router.post('/self-service/:clientId/addon',  authenticate, adminOrAbove, signupCtrl.addAddon);
router.post('/self-service/:clientId/cancel', authenticate, adminOrAbove, signupCtrl.cancelSubscription);

module.exports = router;
