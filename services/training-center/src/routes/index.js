'use strict';
const express = require('express');
const { requireAuth } = require('@ress/auth');
const tracks       = require('../controllers/tracks');
const internal     = require('../controllers/internal');
const liveSessions = require('../controllers/liveSessions');
const exams        = require('../controllers/exams');
const certificates = require('../controllers/certificates');

const router = express.Router();

router.get('/health', (req, res) => res.json({ ok: true, service: 'training-center' }));

// Internal service-to-service webhook — NOT gated by requireAuth. Uses a
// shared secret in a header instead. See services/entitlementBridge.js.
router.post('/internal/events', internal.receiveEvent);

// Everything else needs a valid RESS JWT (issued by Portal).
router.get ('/tracks',              requireAuth, tracks.listTracks);
router.get ('/tracks/:id',          requireAuth, tracks.getTrack);
router.get ('/lessons/:id',         requireAuth, tracks.getLesson);
router.post('/lessons/:id/progress',requireAuth, tracks.postProgress);
router.post('/enrollments',         requireAuth, tracks.postEnrollment);
router.get ('/enrollments/mine',    requireAuth, tracks.myEnrollments);

// Live sessions (P5.1 + P5.2)
router.post('/live-sessions',                       requireAuth, liveSessions.schedule);
router.get ('/live-sessions/:id',                   requireAuth, liveSessions.get);
router.get ('/tracks/:trackId/live-sessions',       requireAuth, liveSessions.listForTrack);
router.post('/live-sessions/:id/close',             requireAuth, liveSessions.close);

// Exams (P5.3)
router.get ('/exams/:id',                           requireAuth, exams.get);
router.get ('/tracks/:trackId/exams',               requireAuth, exams.listForTrack);
router.post('/exams/:id/attempts',                  requireAuth, exams.startAttempt);
router.post('/attempts/:id/submit',                 requireAuth, exams.submit);
router.get ('/attempts/:id',                        requireAuth, exams.getAttempt);

// Certificates (P5.4) — mine + PDF
router.get ('/certificates/mine',                   requireAuth, certificates.listMine);
router.get ('/certificates/:id/pdf',                requireAuth, certificates.getPdf);

// PUBLIC verifier (P5.5) — NOT gated by requireAuth. Anyone with a
// credential ID can check validity. Deliberately routed under /api/verify
// so the auth-gated tree isn't touched.
router.get ('/verify/:credentialId',                certificates.verify);

module.exports = router;
