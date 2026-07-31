'use strict';
/**
 * Tracks / modules / lessons — read-only content browsing endpoints.
 * All gated by @ress/auth's requireAuth (mounted in routes/index.js).
 *
 * P3 MVP: any authenticated user can browse the catalog. Per-enrollment
 * gating on lesson content lands with P4 when license.issued events
 * start auto-enrolling users; for now, browsing is open and progress
 * is per-user.
 */

const Track = require('../models/Track');
const Progress = require('../models/Progress');

async function listTracks(req, res) {
    try {
        const tracks = await Track.listPublished();
        const enrollments = await Progress.listEnrollmentsForUser(req.principal.sub);
        const enrolledIds = new Set(enrollments.map(e => e.trackId));
        return res.json({
            tracks: tracks.map(t => ({ ...t, enrolled: enrolledIds.has(t.id) })),
        });
    } catch (err) {
        req.log?.error?.(`listTracks error: ${err.message}`);
        return res.status(500).json({ error: 'Internal server error.' });
    }
}

async function getTrack(req, res) {
    try {
        const track = await Track.findById(req.params.id);
        if (!track) return res.status(404).json({ error: 'Track not found.' });
        const modules = await Track.listModulesForTrack(track.id);

        // Attach lesson lists per module so the track page renders in one call.
        const modulesWithLessons = [];
        for (const m of modules) {
            const lessons = await Track.listLessonsForModule(m.id, { includeContent: false });
            modulesWithLessons.push({ ...m, lessons });
        }

        // Overlay the user's progress per lesson so the UI can mark
        // completed / in-progress in one pass.
        const progress = await Progress.listProgressForUser(req.principal.sub, { trackId: track.id });
        const progressByLesson = Object.fromEntries(progress.map(p => [p.lessonId, p]));

        return res.json({
            track,
            enrolled: await Progress.isEnrolled(req.principal.sub, track.id),
            modules: modulesWithLessons.map(m => ({
                ...m,
                lessons: m.lessons.map(l => ({
                    ...l,
                    progress: progressByLesson[l.id] || null,
                })),
            })),
        });
    } catch (err) {
        req.log?.error?.(`getTrack error: ${err.message}`);
        return res.status(500).json({ error: 'Internal server error.' });
    }
}

async function getLesson(req, res) {
    try {
        const lesson = await Track.findLessonById(req.params.id);
        if (!lesson) return res.status(404).json({ error: 'Lesson not found.' });

        const progress = await Progress.getProgress(req.principal.sub, lesson.id);

        // Auto-write "in_progress" on view so a track page's completion bar
        // starts filling as soon as the learner opens a lesson. deltaSeconds=0
        // so accidental double-loads don't inflate time. Skip if already
        // completed — don't demote status.
        if (!progress || progress.status !== 'completed') {
            await Progress.recordProgress({
                userId: req.principal.sub, lessonId: lesson.id,
                status: 'in_progress', deltaSeconds: 0,
            });
        }

        return res.json({
            lesson,
            progress: progress || { status: 'in_progress', secondsSpent: 0 },
        });
    } catch (err) {
        req.log?.error?.(`getLesson error: ${err.message}`);
        return res.status(500).json({ error: 'Internal server error.' });
    }
}

async function postProgress(req, res) {
    try {
        const { status, deltaSeconds } = req.body || {};
        const result = await Progress.recordProgress({
            userId:       req.principal.sub,
            lessonId:     req.params.id,
            status,
            deltaSeconds,
        });
        return res.json({ progress: result });
    } catch (err) {
        req.log?.error?.(`postProgress error: ${err.message}`);
        return res.status(500).json({ error: 'Internal server error.' });
    }
}

async function postEnrollment(req, res) {
    try {
        const { trackId } = req.body || {};
        if (!trackId) return res.status(400).json({ error: 'trackId is required.' });
        const track = await Track.findById(trackId);
        if (!track) return res.status(404).json({ error: 'Track not found.' });
        const enrollment = await Progress.enroll({
            userId:    req.principal.sub,
            userEmail: req.principal.email,
            trackId,
            source:    'manual',
        });
        return res.status(201).json({ enrollment });
    } catch (err) {
        req.log?.error?.(`postEnrollment error: ${err.message}`);
        return res.status(500).json({ error: 'Internal server error.' });
    }
}

async function myEnrollments(req, res) {
    try {
        const enrollments = await Progress.listEnrollmentsForUser(req.principal.sub);
        return res.json({ enrollments });
    } catch (err) {
        req.log?.error?.(`myEnrollments error: ${err.message}`);
        return res.status(500).json({ error: 'Internal server error.' });
    }
}

module.exports = { listTracks, getTrack, getLesson, postProgress, postEnrollment, myEnrollments };
