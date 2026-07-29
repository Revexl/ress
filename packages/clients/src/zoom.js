'use strict';
/**
 * Zoom client — Server-to-Server OAuth app for meeting creation,
 * attendance retrieval, and recording links.
 *
 * Consumed by RTP's LiveSession provider abstraction in P6. Alongside
 * the Teams client, they implement the same `LiveSessionProvider`
 * interface so an instructor can pick either at schedule time.
 *
 * Auth: OAuth Server-to-Server (client credentials with account id).
 * See https://developers.zoom.us/docs/internal-apps/s2s-oauth/
 *
 * P0: constructor + config shape only.
 */
module.exports = function createZoomClient(opts = {}) {
    const cfg = {
        accountId:    opts.accountId    || process.env.ZOOM_ACCOUNT_ID,
        clientId:     opts.clientId     || process.env.ZOOM_CLIENT_ID,
        clientSecret: opts.clientSecret || process.env.ZOOM_CLIENT_SECRET,
    };
    return {
        _config: cfg,
        // TODO(P6): createMeeting, getMeeting, listRegistrants,
        //           getPastMeetingParticipants (attendance),
        //           getRecording, deleteRecording
    };
};
