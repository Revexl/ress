# @ress/rbac

Permissions catalog + `requirePermission` middleware, ported and generalized
from the ancorh Phase 2 pattern.

## Cross-cutting vs service-specific

The catalog in `src/index.js` covers **only** the modules the Portal owns
(USER, ROLE, PRODUCT, PARTNER, AUDIT_LOG, SETTINGS). Each service extends
the catalog at boot with its own modules:

- ELS adds: `LICENSE`, `CLIENT`, `BILLING`, `HEARTBEAT`, `FLEET`
- RTP adds: `TRAINING`, `TRACK`, `EXAM`, `CERTIFICATE`, `LIVE_SESSION`

Use `extendCatalog([{ name, key, group, actions }])` — duplicates throw.

## Shadow mode

`requirePermission('X', 'Y', { shadow: true })` mirrors ancorh's Phase 3
shadow-mode enforcement: the check runs, a violation is logged, but the
request proceeds. Use this when wiring a gate for the first time on a
production route so the telemetry surfaces every role that would have
been broken before flipping to hard 403.

Violation logging wires into `@ress/audit` in P4.
