# @ress/audit

Shared audit event shape + pluggable sinks. Every RESS service writes
through this so "who did what" has one shape and one destination.

## What it replaces

- ancorh's per-service audit logging via `auditMiddleware` — same idea,
  now shared across ELS + RTP + Portal.
- ancorh's `PermissionViolation` model — the shadow-mode telemetry sink
  from Phase 3.2 lives here as `writePermissionViolation()`.

## Sinks

P0: console only (JSON per line to stdout).
P1: Postgres sink writing to `ress_portal.audit_events` — shared across
services so a single admin query answers "who touched X".
Later: add an OpenSearch/Loki sink for aggregation without changing callers.

## Event shape

```js
{
  service: 'els' | 'rtp' | 'portal',
  action: 'license.issued',
  actorId, actorEmail,          // Principal.sub, Principal.email
  targetType, targetId,         // 'License', '<id>'
  changes: { before, after, diff },
  context: { ip, userAgent, requestId },
  timestamp,
}
```
