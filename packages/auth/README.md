# @ress/auth

RESS identity kernel. Signs and verifies JWTs; every RESS service imports
`requireAuth` to gate its routes.

## Producers vs consumers

- **Only the Portal** calls `signPrincipal` — it is the identity issuer.
- **Every service** (ELS, RTP, and MarketForge / Content Suite once they
  accept RESS tokens) calls `verifyToken` or mounts `requireAuth`.

## Dev vs prod

- **Dev:** HS256 with a shared secret from `RESS_JWT_SECRET`.
- **Prod:** flip to RS256/ES256 asymmetric keys — same Principal shape, same
  callers, only the key material changes. See the Content Suite pattern in
  `c:\rxl-content\packages\content-core\src\issuer.ts` for reference.

## Extension points (later phases)

- **Token exchange for downstream products** (P2) — Portal will mint a
  short-lived scoped token when a user clicks "Marketing" or "Content" so
  MarketForge / Content Suite receive a fresh token bounded to their audience.
- **Refresh tokens** (P2 or later) — long-lived refresh token flow; today's
  1h access token is enough for the shell.
- **SSO federation** (later) — SAML/OIDC for enterprise customer directories.
