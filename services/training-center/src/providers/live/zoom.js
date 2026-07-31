'use strict';
/**
 * Zoom live-session provider — Server-to-Server OAuth flow.
 *
 * Auth: POST https://zoom.us/oauth/token?grant_type=account_credentials&account_id=...
 *       Basic auth = base64(clientId:clientSecret)
 *       Response carries access_token (short-lived) — cache in memory
 *       with a small skew before expiry.
 *
 * Meetings: POST https://api.zoom.us/v2/users/me/meetings
 *   body: { topic, type:2 (scheduled), start_time, duration, agenda,
 *           settings: { host_video, participant_video, waiting_room,
 *                       auto_recording:'cloud' } }
 *   returns: { id, join_url, start_url, ... }
 *
 * Recording: GET https://api.zoom.us/v2/meetings/{meetingId}/recordings
 * Attendance (past): GET https://api.zoom.us/v2/past_meetings/{uuid}/participants
 *
 * Real API wiring is skipped unless RTP_LIVE_PROVIDER_REAL=true — mock.js
 * satisfies the interface for dev.
 */

let _cachedToken = null;   // { access_token, expiresAt (Date) }

async function _accessToken() {
    if (_cachedToken && _cachedToken.expiresAt > new Date(Date.now() + 60_000)) {
        return _cachedToken.access_token;
    }
    const accountId    = process.env.ZOOM_ACCOUNT_ID;
    const clientId     = process.env.ZOOM_CLIENT_ID;
    const clientSecret = process.env.ZOOM_CLIENT_SECRET;
    if (!accountId || !clientId || !clientSecret) {
        throw new Error('Zoom S2S credentials missing (ZOOM_ACCOUNT_ID / ZOOM_CLIENT_ID / ZOOM_CLIENT_SECRET).');
    }
    const basic = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
    const url   = `https://zoom.us/oauth/token?grant_type=account_credentials&account_id=${encodeURIComponent(accountId)}`;
    const res = await fetch(url, {
        method:  'POST',
        headers: { Authorization: `Basic ${basic}` },
    });
    if (!res.ok) throw new Error(`Zoom token exchange failed: ${res.status} ${await res.text()}`);
    const j = await res.json();
    _cachedToken = {
        access_token: j.access_token,
        expiresAt:    new Date(Date.now() + (j.expires_in || 3600) * 1000),
    };
    return _cachedToken.access_token;
}

async function createMeeting({ topic, startAt, durationMinutes, agenda }) {
    const token = await _accessToken();
    const res = await fetch('https://api.zoom.us/v2/users/me/meetings', {
        method:  'POST',
        headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            topic:       topic || 'RTP Live Session',
            type:        2, // scheduled
            start_time:  new Date(startAt).toISOString(),
            duration:    durationMinutes || 60,
            timezone:    'UTC',
            agenda:      agenda || '',
            settings: {
                host_video:         true,
                participant_video:  false,
                waiting_room:       true,
                auto_recording:     'cloud',
                approval_type:      2,   // no registration required
            },
        }),
    });
    if (!res.ok) throw new Error(`Zoom createMeeting failed: ${res.status} ${await res.text()}`);
    const m = await res.json();
    return {
        providerType:       'zoom',
        providerMeetingId:  String(m.id),
        joinUrl:            m.join_url,
        hostUrl:            m.start_url,
    };
}

async function getRecording(providerMeetingId) {
    const token = await _accessToken();
    const res = await fetch(`https://api.zoom.us/v2/meetings/${encodeURIComponent(providerMeetingId)}/recordings`, {
        headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`Zoom getRecording failed: ${res.status}`);
    const j = await res.json();
    const files = j.recording_files || [];
    if (!files.length) return null;
    // Prefer MP4 video over audio-only.
    const preferred = files.find(f => f.file_type === 'MP4') || files[0];
    return { recordingUrl: preferred.play_url || preferred.download_url };
}

async function getAttendance(providerMeetingId) {
    const token = await _accessToken();
    const res = await fetch(`https://api.zoom.us/v2/past_meetings/${encodeURIComponent(providerMeetingId)}/participants?page_size=300`, {
        headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return [];
    const j = await res.json();
    return (j.participants || []).map(p => ({
        email:            p.user_email || p.name || null,
        joinedAt:         p.join_time  ? new Date(p.join_time)  : null,
        leftAt:           p.leave_time ? new Date(p.leave_time) : null,
        minutesAttended:  Math.round((p.duration || 0) / 60),
    })).filter(a => a.email);
}

module.exports = { createMeeting, getRecording, getAttendance };
