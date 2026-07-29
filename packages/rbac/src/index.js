'use strict';
/**
 * @ress/rbac — permissions catalog + gating middleware.
 *
 * Modelled on the ancorh Phase 2 pattern (single source of truth
 * catalog, MODULE:ACTION strings, alias table, admin-role bypass).
 * Generalized for RESS: catalog covers cross-cutting concerns
 * (USER, PARTNER, PRODUCT, AUDIT_LOG), and each service extends it
 * at boot with service-specific modules (LICENSE, TRAINING, etc).
 *
 * P0 ships only the shell + cross-cutting modules; service-specific
 * modules land in their respective phases.
 */

// ── Group metadata for the admin UI ────────────────────────────────────
const GROUP_META = [
    { name: 'System Administration', color: 'slate' },
    { name: 'Identity & Access',     color: 'indigo' },
    { name: 'Products & Partners',   color: 'violet' },
    { name: 'Audit & Compliance',    color: 'rose' },
];

// ── Cross-cutting permissions the Portal itself owns ───────────────────
const PERMISSIONS_CATALOG = [
    { name: 'Users',      key: 'USER',      group: 'Identity & Access',     actions: ['VIEW', 'CREATE', 'EDIT', 'DELETE'] },
    { name: 'Roles',      key: 'ROLE',      group: 'Identity & Access',     actions: ['VIEW', 'CREATE', 'EDIT', 'DELETE'] },
    { name: 'Products',   key: 'PRODUCT',   group: 'Products & Partners',   actions: ['VIEW', 'CREATE', 'EDIT', 'DELETE'] },
    { name: 'Partners',   key: 'PARTNER',   group: 'Products & Partners',   actions: ['VIEW', 'CREATE', 'EDIT', 'DELETE'] },
    { name: 'Audit Log',  key: 'AUDIT_LOG', group: 'Audit & Compliance',    actions: ['VIEW', 'EXPORT'] },
    { name: 'Settings',   key: 'SETTINGS',  group: 'System Administration', actions: ['VIEW', 'EDIT'] },
];

// Ancorh Phase 2.3 aliasing — verbs that mean the same thing.
const ACTION_ALIASES = {
    VIEW:   ['READ'],
    READ:   ['VIEW'],
    EDIT:   ['UPDATE'],
    UPDATE: ['EDIT'],
};

// Admin roles bypass the catalog check. Same list ancorh's roleUtils uses;
// keep in sync until an ADR consolidates them.
const ADMIN_ROLES = ['admin', 'super admin', 'global admin', 'system admin'];

function _isAdmin(principal) {
    if (!principal) return false;
    const roles = (principal.roles || []).map(r => String(r).toLowerCase());
    return ADMIN_ROLES.some(a => roles.includes(a));
}

/**
 * Programmatic check. Returns boolean. Use inside a controller when the
 * permission depends on request state (e.g. specialized-action gates
 * like PERMIT:APPROVE where you only check if status === 'Approved').
 */
function hasPermission(principal, module, action) {
    if (_isAdmin(principal)) return true;
    if (!principal || !principal.roles) return false;
    const want = `${String(module).toUpperCase()}:${String(action).toUpperCase()}`;
    const perms = principal.permissions || [];
    if (perms.includes(want)) return true;
    // Alias check
    const aliases = ACTION_ALIASES[String(action).toUpperCase()] || [];
    return aliases.some(a => perms.includes(`${String(module).toUpperCase()}:${a}`));
}

/**
 * Express middleware factory. Rejects with 403 if the principal lacks
 * the requested permission. Pass `{ shadow: true }` to log-only (mirrors
 * ancorh Phase 3 shadow mode; PermissionViolation logging happens in
 * @ress/audit).
 */
function requirePermission(module, action, opts = {}) {
    return async function (req, res, next) {
        const ok = hasPermission(req.principal, module, action);
        if (ok) return next();
        if (opts.shadow) {
            // TODO(P4): fire audit event via @ress/audit
            return next();
        }
        return res.status(403).json({
            error:   'permission denied',
            missing: `${String(module).toUpperCase()}:${String(action).toUpperCase()}`,
        });
    };
}

/**
 * Registration hook — a service extends the catalog with its own modules
 * at boot. Duplicate keys throw; last-write-wins is a footgun for RBAC.
 */
function extendCatalog(additional) {
    for (const entry of additional) {
        const clash = PERMISSIONS_CATALOG.find(e => e.key === entry.key);
        if (clash) throw new Error(`@ress/rbac: duplicate module key "${entry.key}"`);
        PERMISSIONS_CATALOG.push(entry);
    }
}

module.exports = {
    GROUP_META,
    PERMISSIONS_CATALOG,
    ADMIN_ROLES,
    hasPermission,
    requirePermission,
    extendCatalog,
};
