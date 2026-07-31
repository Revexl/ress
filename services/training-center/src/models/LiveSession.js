'use strict';
const db = require('../db');

function _row(r) {
    if (!r) return null;
    return {
        id:                  r.id,
        trackId:             r.track_id,
        moduleId:            r.module_id,
        instructorUserId:    r.instructor_user_id,
        instructorEmail:     r.instructor_email,
        title:               r.title,
        agenda:              r.agenda,
        provider:            r.provider,
        providerMeetingId:   r.provider_meeting_id,
        joinUrl:             r.join_url,
        hostUrl:             r.host_url,
        recordingUrl:        r.recording_url,
        scheduledStartAt:    r.scheduled_start_at,
        durationMinutes:     r.duration_minutes,
        status:              r.status,
        createdAt:           r.created_at,
    };
}

async function create({ trackId, moduleId, instructorUserId, instructorEmail,
                        title, agenda, provider, providerMeetingId,
                        joinUrl, hostUrl, scheduledStartAt, durationMinutes }) {
    const r = await db.query(
        `INSERT INTO live_sessions
           (track_id, module_id, instructor_user_id, instructor_email,
            title, agenda, provider, provider_meeting_id, join_url, host_url,
            scheduled_start_at, duration_minutes)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
         RETURNING *`,
        [trackId || null, moduleId || null, instructorUserId, instructorEmail,
         title, agenda || null, provider, providerMeetingId, joinUrl,
         hostUrl || null, scheduledStartAt, durationMinutes || 60]
    );
    return _row(r.rows[0]);
}

async function findById(id) {
    const r = await db.query('SELECT * FROM live_sessions WHERE id = $1', [id]);
    return _row(r.rows[0]);
}

async function listUpcomingForTrack(trackId) {
    const r = await db.query(
        `SELECT * FROM live_sessions
         WHERE track_id = $1 AND status IN ('scheduled', 'live')
         ORDER BY scheduled_start_at ASC`,
        [trackId]
    );
    return r.rows.map(_row);
}

async function updateRecording(id, recordingUrl) {
    await db.query(
        `UPDATE live_sessions SET recording_url = $2, status = 'ended', updated_at = NOW() WHERE id = $1`,
        [id, recordingUrl]
    );
}

async function recordAttendance(liveSessionId, rows) {
    // rows: [{ email, joinedAt, leftAt, minutesAttended, userId? }]
    for (const a of rows) {
        await db.query(
            `INSERT INTO live_session_attendance
                (live_session_id, user_id, user_email, joined_at, left_at, minutes_attended)
             VALUES ($1, $2, $3, $4, $5, $6)
             ON CONFLICT (live_session_id, user_email) DO UPDATE
               SET joined_at        = COALESCE(EXCLUDED.joined_at, live_session_attendance.joined_at),
                   left_at          = COALESCE(EXCLUDED.left_at,   live_session_attendance.left_at),
                   minutes_attended = GREATEST(live_session_attendance.minutes_attended, EXCLUDED.minutes_attended)`,
            [liveSessionId, a.userId || null, a.email, a.joinedAt || null, a.leftAt || null, a.minutesAttended || 0]
        );
    }
}

module.exports = { create, findById, listUpcomingForTrack, updateRecording, recordAttendance };
