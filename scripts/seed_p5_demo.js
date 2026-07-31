'use strict';
/**
 * P5 demo seed — creates one demo exam on the ancorh-full track and
 * takes a passing attempt as the demo learner. Verifies:
 *   - exam upsert
 *   - startAttempt → submit round trip via the HTTP API
 *   - certificate issuer produces a PDF + row
 *   - public verifier resolves the credential ID
 *
 * Idempotent: re-runs upsert the exam by (trackId, slug='demo-final')
 * and rely on the certificate issuer's "return existing active"
 * behaviour so re-runs don't spam certificates.
 */

const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });

const PortalUser  = require('../portal/src/models/PortalUser');
const portalDb    = require('../portal/src/db');
const trainingDb  = require('../services/training-center/src/db');
const Exam        = require('../services/training-center/src/models/Exam');
const issuer      = require('../services/training-center/src/services/certificateIssuer');

const LEARNER_EMAIL = 'learner@customer.demo';
const RTP           = process.env.RTP_PUBLIC_URL || 'http://localhost:5002';
const PORTAL        = 'http://localhost:5000';

async function login() {
    const res = await fetch(`${PORTAL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ email: LEARNER_EMAIL, password: 'Learner@2026' }),
    });
    if (!res.ok) throw new Error(`login failed: ${res.status} ${await res.text()}`);
    const j = await res.json();
    return j.token;
}

async function ensureExam(trackId) {
    const questions = [
        {
            id:      'q1',
            type:    'mcq',
            prompt:  'Which lifecycle stage in Ancorh represents an asset that has been retired from service?',
            choices: ['Operational', 'Under Maintenance', 'Decommissioned', 'Planned'],
            correct: 'Decommissioned',
            points:  1,
            explain: 'See module 2, "Lifecycle transitions".',
        },
        {
            id:      'q2',
            type:    'true_false',
            prompt:  "Ancorh's compliance engine can auto-create a CAPA from a deviation.",
            correct: 'true',
            points:  1,
        },
        {
            id:      'q3',
            type:    'multi_select',
            prompt:  'Which of these are Wave 1 lifecycle deliverables? (select all that apply)',
            choices: ['Warranty claims', 'RCA 5-Why', 'Disposal record', 'BOM management'],
            correct: ['Warranty claims', 'Disposal record'],
            points:  2,
        },
    ];
    const examId = await Exam.upsert({
        trackId,
        slug:              'demo-final',
        title:             'Ancorh Fundamentals — Demo Final',
        description:       'Small quiz to demo the P5 exam flow.',
        questions,
        timeLimitMinutes:  30,
        attemptsAllowed:   3,
        passingScorePct:   60,
        isPublished:       true,
    });
    console.log(`[seed] exam upserted: id=${examId}`);
    return examId;
}

async function takeExam(token, examId) {
    const startRes = await fetch(`${RTP}/api/exams/${examId}/attempts`, {
        method: 'POST', headers: { Authorization: `Bearer ${token}` },
    });
    if (!startRes.ok) throw new Error(`start attempt: ${startRes.status} ${await startRes.text()}`);
    const { attemptId } = await startRes.json();
    console.log(`[seed] attempt started: ${attemptId}`);

    const answers = { q1: 'Decommissioned', q2: 'true', q3: ['Warranty claims', 'Disposal record'] };
    const submitRes = await fetch(`${RTP}/api/attempts/${attemptId}/submit`, {
        method:  'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body:    JSON.stringify({ answers }),
    });
    const graded = await submitRes.json();
    if (!submitRes.ok) throw new Error(`submit: ${JSON.stringify(graded)}`);
    console.log(`[seed] attempt graded: score=${graded.attempt.scorePct}% passed=${graded.attempt.passed}`);
    return graded.attempt;
}

async function issueCertIfPassed(attempt, trackId, learner) {
    if (!attempt.passed) {
        console.log('[seed] attempt did not pass — no certificate issued');
        return null;
    }
    const cert = await issuer.issue({
        userId:            learner.id,
        userEmail:         learner.email,
        userDisplayName:   learner.displayName,
        trackId,
        achievedScorePct:  attempt.scorePct,
    });
    console.log(`[seed] certificate issued: ${cert.credentialId}  pdf=${cert.pdfPath ? 'yes' : 'no'}`);
    return cert;
}

async function verifyPublic(credentialId) {
    const res = await fetch(`${RTP}/api/verify/${credentialId}`);
    const j = await res.json();
    console.log(`[seed] PUBLIC verifier response:`, JSON.stringify(j, null, 2));
}

async function main() {
    console.log('[seed] P5 demo — exam + certificate + public verifier');
    const learner = await PortalUser.findByEmail(LEARNER_EMAIL);
    if (!learner) throw new Error('run seed:p4 first to create the learner user');
    console.log(`[seed] learner: ${learner.email} (id=${learner.id})`);

    // Resolve the ancorh-full track id.
    const trackR = await trainingDb.query(
        `SELECT id FROM tracks WHERE product_key = 'ancorh' AND slug = 'ancorh-full'`
    );
    if (!trackR.rows[0]) throw new Error('ancorh-full track not found — run the P3.3 importer');
    const trackId = trackR.rows[0].id;

    const examId = await ensureExam(trackId);
    const token = await login();
    const attempt = await takeExam(token, examId);
    const cert = await issueCertIfPassed(attempt, trackId, learner);
    if (cert) await verifyPublic(cert.credentialId);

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
