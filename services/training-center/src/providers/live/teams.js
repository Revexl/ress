'use strict';
/**
 * Microsoft Teams live-session provider — Graph API app-only auth.
 *
 * Auth: client credentials against the tenant. Cached like the Zoom
 * adapter.
 *
 * Meetings: POST https://graph.microsoft.com/v1.0/users/{organizerUserId}/onlineMeetings
 *   body: { subject, startDateTime, endDateTime, participants: { organizer: { identity: { user: { id } } } } }
 *   returns: { id, joinWebUrl, joinUrl, ... }
 *
 * Attendance: GET https://graph.microsoft.com/v1.0/users/{organizerId}/onlineMeetings/{meetingId}/attendanceReports
 *   then GET .../attendanceReports/{reportId}/attendanceRecords
 *
 * Real API wiring skipped unless RTP_LIVE_PROVIDER_REAL=true.
 */

let _cachedToken = null;

async function _accessToken() {
    if (_cachedToken && _cachedToken.expiresAt > new Date(Date.now() + 60_000)) {
        return _cachedToken.access_token;
    }
    const tenantId     = process.env.TEAMS_TENANT_ID;
    const clientId     = process.env.TEAMS_CLIENT_ID;
    const clientSecret = process.env.TEAMS_CLIENT_SECRET;
    if (!tenantId || !clientId || !clientSecret) {
        throw new Error('Teams (Graph) credentials missing (TEAMS_TENANT_ID / TEAMS_CLIENT_ID / TEAMS_CLIENT_SECRET).');
    }
    const url = `https://login.microsoftonline.com/${encodeURIComponent(tenantId)}/oauth2/v2.0/token`;
    const body = new URLSearchParams({
        client_id:     clientId,
        client_secret: clientSecret,
        scope:         'https://graph.microsoft.com/.default',
        grant_type:    'client_credentials',
    });
    const res = await fetch(url, {
        method:  'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
    });
    if (!res.ok) throw new Error(`Teams token exchange failed: ${res.status} ${await res.text()}`);
    const j = await res.json();
    _cachedToken = {
        access_token: j.access_token,
        expiresAt:    new Date(Date.now() + (j.expires_in || 3600) * 1000),
    };
    return _cachedToken.access_token;
}

async function createMeeting({ topic, startAt, durationMinutes, agenda, organizerAadUserId }) {
    if (!organizerAadUserId) throw new Error('Teams createMeeting: organizerAadUserId required (Graph needs an AAD user id, not an email)');
    const token = await _accessToken();
    const start = new Date(startAt);
    const end   = new Date(start.getTime() + (durationMinutes || 60) * 60_000);
    const res = await fetch(`https://graph.microsoft.com/v1.0/users/${encodeURIComponent(organizerAadUserId)}/onlineMeetings`, {
        method:  'POST',
        headers: {
            Authorization:  `Bearer ${token}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            subject:       topic || 'RTP Live Session',
            startDateTime: start.toISOString(),
            endDateTime:   end.toISOString(),
            // agenda goes into the description; Graph doesn't have a dedicated field
            joinInformation: agenda ? { content: agenda, contentType: 'text' } : undefined,
        }),
    });
    if (!res.ok) throw new Error(`Teams createMeeting failed: ${res.status} ${await res.text()}`);
    const m = await res.json();
    return {
        providerType:       'teams',
        providerMeetingId:  m.id,
        joinUrl:            m.joinWebUrl || m.joinUrl,
        hostUrl:            m.joinWebUrl || m.joinUrl,
    };
}

async function getRecording(/* providerMeetingId */) {
    // Teams meeting recordings live in the organizer's OneDrive; the
    // Graph call chain is materially more involved than Zoom's. For MVP
    // this returns null; wire up when a recording flow lands.
    return null;
}

async function getAttendance(providerMeetingId, { organizerAadUserId } = {}) {
    if (!organizerAadUserId) return [];
    const token = await _accessToken();
    const reportsRes = await fetch(
        `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(organizerAadUserId)}/onlineMeetings/${encodeURIComponent(providerMeetingId)}/attendanceReports`,
        { headers: { Authorization: `Bearer ${token}` } }
    );
    if (!reportsRes.ok) return [];
    const reports = await reportsRes.json();
    const first   = reports?.value?.[0];
    if (!first) return [];
    const recRes = await fetch(
        `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(organizerAadUserId)}/onlineMeetings/${encodeURIComponent(providerMeetingId)}/attendanceReports/${first.id}/attendanceRecords`,
        { headers: { Authorization: `Bearer ${token}` } }
    );
    if (!recRes.ok) return [];
    const recs = await recRes.json();
    return (recs.value || []).map(r => ({
        email:           r.emailAddress || null,
        joinedAt:        r.attendanceIntervals?.[0]?.joinDateTime  ? new Date(r.attendanceIntervals[0].joinDateTime)  : null,
        leftAt:          r.attendanceIntervals?.at(-1)?.leaveDateTime ? new Date(r.attendanceIntervals.at(-1).leaveDateTime) : null,
        minutesAttended: Math.round((r.totalAttendanceInSeconds || 0) / 60),
    })).filter(a => a.email);
}

module.exports = { createMeeting, getRecording, getAttendance };
