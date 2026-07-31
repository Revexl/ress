'use strict';
/**
 * LiveSessionProvider — the interface Zoom + Teams both implement.
 *
 *   createMeeting({ topic, startAt, durationMinutes, agenda }) => Promise<{
 *     providerType, providerMeetingId, joinUrl, hostUrl?
 *   }>
 *   getRecording(providerMeetingId) => Promise<{ recordingUrl } | null>
 *   getAttendance(providerMeetingId) => Promise<[
 *     { email, joinedAt, leftAt, minutesAttended }
 *   ]>
 *
 * The picker (`pick(providerKey)`) returns the concrete adapter. Adding a
 * third provider = drop a file in this directory and register it here.
 *
 * Real API wiring is behind `RTP_LIVE_PROVIDER_REAL=true`. Default is
 * mock — deterministic fake IDs so the flow works without Zoom/Teams
 * credentials during development.
 */

const zoom  = require('./zoom');
const teams = require('./teams');
const mock  = require('./mock');

const PROVIDERS = {
    zoom,
    teams,
    mock,
};

function pick(providerKey) {
    const key = String(providerKey || '').toLowerCase();
    // If a real provider is asked for but real integrations are disabled,
    // silently return the mock for that provider — it stamps the same
    // providerType so the row shape stays correct.
    if (process.env.RTP_LIVE_PROVIDER_REAL !== 'true') {
        return mock.forProvider(key);
    }
    const adapter = PROVIDERS[key];
    if (!adapter || !adapter.createMeeting) {
        throw new Error(`Unknown or unimplemented live-session provider: '${providerKey}'`);
    }
    return adapter;
}

module.exports = { pick };
