'use strict';
/**
 * Portal admin controller — surfaces for admin-only observability.
 *
 * GET /api/admin/audit-events
 *   Recent audit_events rows across every service. Supports ?service=
 *   and ?action= filters and ?limit= (default 100, cap 500).
 *
 * All endpoints check `admin` role — the requirePermission machinery in
 * @ress/rbac gives us a helper, but for Portal-owned pages the cheapest
 * check is `req.principal.roles.includes('admin')`.
 */

const db = require('../db');

function _requireAdmin(req, res) {
    if (!req.principal?.roles?.includes('admin')) {
        res.status(403).json({ error: 'Admin only.' });
        return false;
    }
    return true;
}

async function listAuditEvents(req, res) {
    if (!_requireAdmin(req, res)) return;
    try {
        const limit = Math.min(Number(req.query.limit) || 100, 500);
        const clauses = [];
        const params  = [];
        if (req.query.service) {
            params.push(String(req.query.service));
            clauses.push(`service = $${params.length}`);
        }
        if (req.query.action) {
            params.push(String(req.query.action));
            clauses.push(`action = $${params.length}`);
        }
        const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
        params.push(limit);
        const r = await db.query(
            `SELECT id, service, action, actor_email, target_type, target_id, changes, created_at
             FROM audit_events
             ${where}
             ORDER BY created_at DESC
             LIMIT $${params.length}`,
            params
        );
        // Distinct services + actions for the filter chips on the UI side.
        const summaryQ = await db.query(`
            SELECT service, COUNT(*)::int AS n
            FROM audit_events
            GROUP BY service
            ORDER BY n DESC
        `);
        return res.json({
            events: r.rows.map(row => ({
                id:          Number(row.id),
                service:     row.service,
                action:      row.action,
                actorEmail:  row.actor_email,
                targetType:  row.target_type,
                targetId:    row.target_id,
                changes:     row.changes,
                createdAt:   row.created_at,
            })),
            serviceCounts: summaryQ.rows,
        });
    } catch (err) {
        req.log?.error?.(`listAuditEvents error: ${err.message}`);
        return res.status(500).json({ error: 'Internal server error.' });
    }
}

module.exports = { listAuditEvents };
