'use strict';
/**
 * P4 demo seed — verifies the ELS→RTP entitlement bridge end-to-end.
 *
 * What it does (idempotent):
 *   1. Ensures a Portal 'learner' user exists (learner@customer.demo).
 *   2. POSTs a synthetic license.issued event to RTP's internal webhook —
 *      same payload ELS's controller would emit if licenses carried users[].
 *   3. Waits a beat, queries ress_training.enrollments for that user,
 *      prints what landed.
 *
 * Why synthetic and not a real ELS-issued license: ELS today doesn't own
 * a customer-user directory, so its LICENSE_ISSUED payload has no users[]
 * field for RTP to enroll. Wiring ELS to a real customer-user directory
 * is out of P4 scope; the bridge itself is what P4.3 needed to prove,
 * and this seed proves it works.
 *
 * Usage: npm run seed:p4        (add to root package.json)
 *   or:  node scripts/seed_p4_demo.js
 */

const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });

const PortalUser = require('../portal/src/models/PortalUser');
const portalDb   = require('../portal/src/db');
const trainingDb = require('../services/training-center/src/db');

const LEARNER_EMAIL = 'learner@customer.demo';
const LEARNER_PW    = 'Learner@2026';
const RTP_URL       = process.env.EVENT_WEBHOOK_URLS?.split(',')[0]?.trim() || 'http://localhost:5002/api/internal/events';
const SECRET        = process.env.EVENT_WEBHOOK_SECRET;

async function ensureLearner() {
    const existing = await PortalUser.findByEmail(LEARNER_EMAIL);
    if (existing) {
        console.log(`[seed] learner exists: ${existing.email} (id=${existing.id})`);
        return existing;
    }
    const user = await PortalUser.create({
        email:         LEARNER_EMAIL,
        password:      LEARNER_PW,
        displayName:   'Customer Learner',
        roles:         ['learner'],
        productAccess: [{ product: 'ancorh', roles: ['learner'] }],
    });
    console.log(`[seed] created learner: ${user.email} (id=${user.id})`);
    return user;
}

async function fireLicenseIssued(learnerId) {
    if (!SECRET) throw new Error('EVENT_WEBHOOK_SECRET not set — bridge would refuse the POST');
    const licenseId = `demo-lic-${Date.now()}`;
    const body = {
        id:        `demo-evt-${Date.now()}`,
        name:      'license.issued',
        timestamp: new Date().toISOString(),
        source:    'seed:p4-demo',
        payload: {
            licenseId,
            licenseKey: 'ANCH-DEMO-XXXX',
            clientId:   'demo-client',
            product:    'ancorh',
            tier:       'Enterprise',
            modules:    ['core', 'ehs'],
            userLimit:  10,
            perpetual:  true,
            users:      [ { id: learnerId, email: LEARNER_EMAIL } ],
        },
    };
    const res = await fetch(RTP_URL, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json', 'X-Ress-Event-Secret': SECRET },
        body:    JSON.stringify(body),
    });
    const txt = await res.text();
    if (!res.ok) throw new Error(`RTP webhook ${res.status}: ${txt}`);
    console.log(`[seed] posted license.issued → RTP responded ${res.status} ${txt}`);
    return licenseId;
}

async function verifyEnrollments(learnerId, licenseId) {
    // The webhook dispatches in setImmediate, so give it a beat.
    await new Promise(r => setTimeout(r, 500));
    const r = await trainingDb.query(`
        SELECT e.status, e.source, e.source_ref, e.enrolled_at,
               t.slug AS track_slug, t.title AS track_title
        FROM enrollments e
        JOIN tracks t ON t.id = e.track_id
        WHERE e.user_id = $1
        ORDER BY e.enrolled_at DESC
    `, [learnerId]);
    console.log(`[seed] enrollments for ${LEARNER_EMAIL}:`);
    if (r.rowCount === 0) {
        console.log('  (none — bridge did not fire, check RTP logs)');
    }
    for (const row of r.rows) {
        console.log(`  - ${row.track_slug.padEnd(20)} status=${row.status} source=${row.source} ref=${row.source_ref || '-'}`);
    }
    console.log(`[seed] target license was: ${licenseId}`);
}

async function main() {
    console.log('[seed] starting P4 demo seed…');
    console.log(`[seed] webhook target: ${RTP_URL}`);
    const learner = await ensureLearner();
    const licenseId = await fireLicenseIssued(learner.id);
    await verifyEnrollments(learner.id, licenseId);
    await portalDb.close();
    await trainingDb.close();
    console.log('[seed] done');
}

main().catch(err => {
    console.error('[seed] FAILED:', err.message);
    portalDb.close().catch(() => {});
    trainingDb.close().catch(() => {});
    process.exit(1);
});
