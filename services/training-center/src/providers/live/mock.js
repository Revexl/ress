'use strict';
/**
 * Mock live-session provider. Deterministic fake IDs + URLs so RTP's
 * schedule → attend → recording flow works without real Zoom/Teams
 * credentials in dev.
 *
 * `forProvider(key)` returns a mock that reports itself as the requested
 * provider (`providerType: 'zoom' | 'teams' | 'mock'`). That way rows
 * created in mock mode look identical to rows created in real mode —
 * only the meeting IDs are fake.
 */

const crypto = require('crypto');

function _makeMeetingId(providerKey) {
    return `${providerKey}-mock-${crypto.randomBytes(6).toString('hex')}`;
}

function _joinUrl(providerKey, meetingId) {
    if (providerKey === 'zoom')  return `https://zoom.us/j/${meetingId}?tk=mock`;
    if (providerKey === 'teams') return `https://teams.microsoft.com/l/meetup-join/${meetingId}`;
    return `http://localhost:3300/live/${meetingId}`;
}

function forProvider(providerKey) {
    const key = providerKey || 'mock';
    return {
        async createMeeting({ topic, startAt, durationMinutes /*, agenda */ }) {
            const providerMeetingId = _makeMeetingId(key);
            return {
                providerType:      key,
                providerMeetingId,
                joinUrl:           _joinUrl(key, providerMeetingId),
                hostUrl:           _joinUrl(key, providerMeetingId) + '&role=host',
                _mock:             true,
                _startAt:          startAt,
                _durationMinutes:  durationMinutes,
                _topic:            topic,
            };
        },
        async getRecording(/* providerMeetingId */) {
            // Simulate "not yet uploaded" the first ~5min then a fake URL.
            // For P5 MVP just always return null; poller wires the real
            // check once RTP_LIVE_PROVIDER_REAL=true.
            return null;
        },
        async getAttendance(/* providerMeetingId */) {
            return [];
        },
    };
}

module.exports = { forProvider };
