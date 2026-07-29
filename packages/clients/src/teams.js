'use strict';
/**
 * Microsoft Teams client — Graph API app-only auth for creating Teams
 * meetings, retrieving attendance reports, and pulling recordings.
 *
 * Consumed by RTP's LiveSession provider abstraction in P6. Alongside
 * Zoom, they implement the same `LiveSessionProvider` interface.
 *
 * Auth: Microsoft Graph app-only (client credentials against a tenant).
 * See https://learn.microsoft.com/en-us/graph/auth-v2-service
 *
 * P0: constructor + config shape only.
 */
module.exports = function createTeamsClient(opts = {}) {
    const cfg = {
        tenantId:     opts.tenantId     || process.env.TEAMS_TENANT_ID,
        clientId:     opts.clientId     || process.env.TEAMS_CLIENT_ID,
        clientSecret: opts.clientSecret || process.env.TEAMS_CLIENT_SECRET,
    };
    return {
        _config: cfg,
        // TODO(P6): createOnlineMeeting, getMeetingAttendanceReport,
        //           listRecordings
    };
};
