'use strict';
const Exam    = require('../models/Exam');
const Attempt = require('../models/Attempt');
const { gradeAttempt } = require('../services/grader');
const audit  = require('@ress/audit');
const logger = require('../services/logger');

/**
 * GET /api/exams/:id
 *   Returns exam metadata + questions (without correct answers).
 */
async function get(req, res) {
    try {
        const exam = await Exam.findById(req.params.id, { includeCorrect: false });
        if (!exam || !exam.isPublished) return res.status(404).json({ error: 'Exam not found.' });
        const attemptsUsed = await Attempt.countForUser(exam.id, req.principal.sub);
        const best = await Attempt.bestScoreForUser(exam.id, req.principal.sub);
        return res.json({
            exam,
            attemptsUsed,
            attemptsRemaining: exam.attemptsAllowed === 0 ? null : Math.max(0, exam.attemptsAllowed - attemptsUsed),
            bestScore: best,
        });
    } catch (err) {
        return res.status(500).json({ error: err.message });
    }
}

/**
 * GET /api/tracks/:trackId/exams
 */
async function listForTrack(req, res) {
    try {
        const exams = await Exam.listForTrack(req.params.trackId);
        return res.json({ exams });
    } catch (err) {
        return res.status(500).json({ error: err.message });
    }
}

/**
 * POST /api/exams/:id/attempts — start an attempt.
 */
async function startAttempt(req, res) {
    try {
        const exam = await Exam.findById(req.params.id, { includeCorrect: false });
        if (!exam || !exam.isPublished) return res.status(404).json({ error: 'Exam not found.' });

        const used = await Attempt.countForUser(exam.id, req.principal.sub);
        if (exam.attemptsAllowed > 0 && used >= exam.attemptsAllowed) {
            return res.status(409).json({ error: 'No attempts remaining.' });
        }

        const attempt = await Attempt.startAttempt({
            examId:    exam.id,
            userId:    req.principal.sub,
            userEmail: req.principal.email,
        });

        await audit.write({
            service:   'rtp',
            action:    'exam.attempt.started',
            actorId:   req.principal.sub,
            actorEmail: req.principal.email,
            targetType: 'Exam',
            targetId:   exam.id,
            changes:    { attemptId: attempt.id, attemptNumber: used + 1 },
            context:    {},
        });

        return res.status(201).json({ attemptId: attempt.id, startedAt: attempt.started_at });
    } catch (err) {
        logger.error(`startAttempt: ${err.message}`);
        return res.status(500).json({ error: err.message });
    }
}

/**
 * POST /api/attempts/:id/submit
 *   body: { answers: { <questionId>: <answer> } }
 *   Grades server-side and returns the scored attempt.
 */
async function submit(req, res) {
    try {
        const existing = await Attempt.findById(req.params.id);
        if (!existing) return res.status(404).json({ error: 'Attempt not found.' });
        if (existing.userId !== req.principal.sub) return res.status(403).json({ error: 'Not your attempt.' });
        if (existing.submittedAt) return res.status(409).json({ error: 'Already submitted.' });

        const exam = await Exam.findById(existing.examId, { includeCorrect: true });
        if (!exam) return res.status(404).json({ error: 'Exam gone.' });

        const answers = (req.body && req.body.answers) || {};
        const grade = gradeAttempt({ questions: exam.questions, answers });
        const passed = !grade.needsManual && grade.scorePct >= exam.passingScorePct;

        const scored = await Attempt.submitGrading(existing.id, {
            answers,
            perQuestion:  grade.perQuestion,
            totalPoints:  grade.totalPoints,
            earnedPoints: grade.earnedPoints,
            scorePct:     grade.scorePct,
            passed,
            needsManual:  grade.needsManual,
        });

        await audit.write({
            service:   'rtp',
            action:    'exam.attempt.submitted',
            actorId:   req.principal.sub,
            actorEmail: req.principal.email,
            targetType: 'Attempt',
            targetId:   scored.id,
            changes:    { examId: exam.id, scorePct: scored.scorePct, passed, needsManual: grade.needsManual },
            context:    {},
        });

        // If this pass triggers track completion, hook the certificate
        // issuer here in P5.4. For now we just return the score.
        return res.json({ attempt: scored });
    } catch (err) {
        logger.error(`submit: ${err.message}`);
        return res.status(500).json({ error: err.message });
    }
}

async function getAttempt(req, res) {
    try {
        const a = await Attempt.findById(req.params.id);
        if (!a) return res.status(404).json({ error: 'Not found.' });
        if (a.userId !== req.principal.sub) return res.status(403).json({ error: 'Not your attempt.' });
        return res.json({ attempt: a });
    } catch (err) {
        return res.status(500).json({ error: err.message });
    }
}

module.exports = { get, listForTrack, startAttempt, submit, getAttempt };
