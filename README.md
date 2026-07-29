# RESS — Revexl Enterprise Shared Services

The internal shared-services layer for the Revexl product portfolio. Not sold on
its own — it is the plumbing that lets Ancorh, AegisMM, Uplift, and future
products share one identity, one entitlement flow, one portal, one training
system, one license authority.

## What lives here

| Component | Role |
|---|---|
| **Portal** (`portal/`) | The single front door — login, dashboard tiles, SSO handoff to MarketForge and Content Suite. |
| **License Server / ELS** (`services/license-server/`) | Absorbed from `ancorh/license-server`. Refactored to import shared kernel packages. |
| **Training Center / RTP** (`services/training-center/`) | New. Replaces the static Ancorh + AegisMM training sites; adds enrollment, progress, exams, certificates, live sessions. |
| **Shared kernel** (`packages/*`) | Auth, RBAC, product catalog, event bus, audit, cross-product clients. |

## What lives outside RESS (and why)

| Product | Repo | Reason |
|---|---|---|
| **MarketForge** | `c:\marketforge` | Sold as a standalone product. RESS Portal SSOs into it. |
| **Content Suite (DocVault + AssetForge)** | `c:\rxl-content` | Separate product line, sold on its own. RESS + MarketForge consume it via `@rxl/content-sdk`. |
| **Ancorh, AegisMM, Uplift, …** | Each in its own repo | Product apps. They trust RESS-issued JWTs for user identity + entitlement. |

## Locked decisions (do not relitigate without an ADR)

1. **CJS Node** for services + packages. Chosen over TypeScript to keep the ELS
   refactor small; MarketForge and rxl-content stay TS in their own repos.
2. **npm workspaces** (built into Node) for the monorepo. Not Turborepo — RESS's
   graph is small enough not to need it.
3. **One shared Postgres cluster** for prod launch; split into per-service
   clusters only when a service outgrows the shared box.
4. **Portal is the identity source of truth.** ELS, RTP, MarketForge, and
   Content Suite all trust RESS-issued JWTs. Deep-linking into any product
   goes through the Portal for token exchange.
5. **Product registry** (`packages/products`) is the single place a new product
   (Ancorh, Uplift, future) is declared. Every consumer reads from it.
6. **Event bus is an interface** (`packages/events`). In-process EventEmitter
   for dev; swap to Kafka/RabbitMQ or SNS/SQS in prod without touching
   callers — same pattern as MarketForge's jobs queue seam.
7. **Partner** entity is declared here (`packages/partners`) but the primary
   UX lives inside MarketForge — RESS Portal creates a Partner, emits
   `partner.added`, MarketForge provisions the workspace on its side.

## Phasing

| Phase | Status | Deliverable |
|---|---|---|
| **P0** | ✅ **scaffolded** | Monorepo shell, six shared packages, docker-compose Postgres, this README |
| P1 | pending | ELS refactored to import shared kernel (no behavior change) |
| P2 | pending | Portal shell + auth issuance + tiles (Licenses / Training / Marketing SSO / Content SSO) |
| P3 | pending | RTP: models, importer for existing Ancorh + Aegis content, learner UI, progress |
| P4 | pending | ELS → RTP entitlement bus, Product×Tier→Track mapping |
| P5 | pending | RTP exams + attempts + certificates (PDF) |
| P6 | pending | RTP live sessions (Zoom + Teams providers) |
| P7 | pending | MarketForge Partner extension (separate PR in `c:\marketforge`) |
| P8 | pending | End-to-end: create Partner → provisions in MF → co-branded generation → attribution event to ELS |
| P9 | pending | Retire static training sites (redirects) |

## Dev

```bash
# 1. Bring up Postgres
cp .env.example .env
npm run dev:db

# 2. Install workspaces (once packages/* have real deps)
npm install

# 3. From P1 onward, individual services will get their own `npm run dev`
```

Postgres exposes three per-service DBs on first boot: `ress_license`, `ress_training`, `ress_portal`. See `infra/dev/init-db.sh`.

## Cross-service event flows

Three flows are the reason RESS exists:

1. **License → Training enrollment**
   `ELS.license.issued` → RTP auto-enrolls the license's users in the tracks
   the tier unlocks.

2. **Partner → Marketing (SSO + entitlement)**
   `Portal.partner.added` → MarketForge provisions the partner workspace with
   brand-token overrides.

3. **Publication → License attribution (commission tracking)**
   `MarketForge.publication.published` → ELS records the partner attribution
   on the resulting license for commission calc.

All three ride `packages/events`.
