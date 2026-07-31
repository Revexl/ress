'use strict';
const LiveSession = require('../models/LiveSession');
const providers   = require('../providers/live');
const audit       = require('@ress/audit');
const logger      = require('../services/logger');

/**
 * POST /api/live-sessions
 *   body: { trackId?, moduleId?, provider: 'zoom'|'teams'|'mock',
 *           title, agenda?, scheduledStartAt, durationMinutes? }
 * Instructor role required (checked here — RTP doesn't have RBAC middleware
 * yet; enforce inline until P6 or later).
 */
async function schedule(req, res) {
    try {
        const p = req.principal;
        const roles = (p?.roles || []).map(r => String(r).toLowerCase());
        const canSchedule = roles.includes('admin') || roles.includes('instructor') || roles.includes('super admin');
        if (!canSchedule) return res.status(403).json({ error: 'Only admin/instructor can schedule live sessions.' });

        const { trackId, moduleId, provider, title, agenda, scheduledStartAt, durationMinutes } = req.body || {};
        if (!provider || !title || !scheduledStartAt) {
            return res.status(400).json({ error: 'provider, title, and scheduledStartAt are required.' });
        }

        const adapter = providers.pick(provider);
        const meeting = await adapter.createMeeting({
            topic:            title,
            agenda,
            startAt:          scheduledStartAt,
            durationMinutes:  Number(durationMinutes) || 60,
        });

        const session = await LiveSession.create({
            trackId, moduleId,
            instructorUserId: p.sub,
            instructorEmail:  p.email,
            title, agenda,
            provider:          meeting.providerType,
            providerMeetingId: meeting.providerMeetingId,
            joinUrl:           meeting.joinUrl,
            hostUrl:           meeting.hostUrl,
            scheduledStartAt,
            durationMinutes,
        });

        await audit.write({
            service:   'rtp',
            action:    'live_session.scheduled',
            actorId:   p.sub,
            actorEmail: p.email,
            targetType: 'LiveSession',
            targetId:   session.id,
            changes:    { provider: meeting.providerType, title, trackId },
            context:    {},
        });

        return res.status(201).json({ session });
    } catch (err) {
        logger.error(`schedule live session: ${err.message}`);
        return res.status(500).json({ error: err.message });
    }
}

async function get(req, res) {
    try {
        const session = await LiveSession.findById(req.params.id);
        if (!session) return res.status(404).json({ error: 'Not found.' });
        return res.json({ session });
    } catch (err) {
        return res.status(500).json({ error: err.message });
    }
}

async function listForTrack(req, res) {
    try {
        const sessions = await LiveSession.listUpcomingForTrack(req.params.trackId);
        return res.json({ sessions });
    } catch (err) {
        return res.status(500).json({ error: err.message });
    }
}

/**
 * POST /api/live-sessions/:id/close
 * Instructor triggers when the session ends. Fetches recording +
 * attendance from the provider, persists, marks status=ended.
 */
async function close(req, res) {
    try {
        const session = await LiveSession.findById(req.params.id);
        if (!session) return res.status(404).json({ error: 'Not found.' });
        const adapter = providers.pick(session.provider);

        const recording = await adapter.getRecording(session.providerMeetingId).catch(() => null);
        const attendance = await adapter.getAttendance(session.providerMeetingId).catch(() => []);

        if (Array.isArray(attendance) && attendance.length) {
            await LiveSession.recordAttendance(session.id, attendance);
        }
        await LiveSession.updateRecording(session.id, recording?.recordingUrl || null);

        await audit.write({
            service:   'rtp',
            action:    'live_session.closed',
            actorId:   req.principal?.sub || null,
            actorEmail: req.principal?.email || null,
            targetType: 'LiveSession',
            targetId:   session.id,
            changes:    { attendees: attendance.length, hasRecording: !!recording },
            context:    {},
        });

        return res.json({ ok: true, attendees: attendance.length, recordingUrl: recording?.recordingUrl || null });
    } catch (err) {
        return res.status(500).json({ error: err.message });
    }
}

module.exports = { schedule, get, listForTrack, close };
