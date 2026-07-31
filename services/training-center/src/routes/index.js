'use strict';
const express = require('express');
const { requireAuth } = require('@ress/auth');
const tracks = require('../controllers/tracks');
const internal = require('../controllers/internal');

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

module.exports = router;
