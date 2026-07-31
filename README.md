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
| P0 | ✅ shipped | Monorepo shell, six shared packages, docker-compose Postgres + Mongo |
| P1 | ✅ shipped | ELS refactored into `services/license-server/`, dual-token auth, `@ress/products` cross-check, event emissions on license lifecycle, Winston as `@ress/audit` sink |
| P2 | ✅ shipped | Portal API (5000) + Vite/React frontend (5173). Bootstrap admin. Login + SSO handoff via URL fragment. ELS federation lookup + auto-provisioning |
| P3 | ✅ shipped | RTP: schema, importer (163 lessons live: Ancorh 128, AegisMM 35), read-only API, Vite/React learner UI (3300), Training tile wired |
| **P4** | **in progress** | Postgres audit sink, entitlement bus (ELS→RTP auto-enroll), Product×Tier→Track mapping, seed script, Portal admin page |
| P5 | pending | RTP live sessions (Zoom + Teams), exams + attempts + certificates (PDF) |
| P6 | pending | MarketForge Partner extension (separate PR in `c:\marketforge`) |
| P7 | pending | Retire static training sites (redirects) |

## Dev

```bash
# 1. Bring up shared infra (Postgres :5433 + Mongo :27017)
cp .env.example .env
npm run dev:db

# 2. Install workspaces (once)
npm install

# 3. Apply pending migrations
npm run migrate

# 4. Boot the everyday four (Portal API + UI, RTP API + UI)
npm run dev
```

Postgres has three per-service DBs: `ress_license` (unused so far — ELS is on Mongo), `ress_training`, `ress_portal`.

### Ports

| Service | Port | Command |
|---|---|---|
| Postgres | 5433 | `npm run dev:db` |
| Mongo | 27017 | `npm run dev:db` |
| Portal API | 5000 | `npm run dev:portal-api` (or `npm run dev`) |
| Portal frontend | 5173 | `npm run dev:portal-ui` (or `npm run dev`) |
| RTP API | 5002 | `npm run dev:rtp-api` (or `npm run dev`) |
| RTP frontend | 3300 | `npm run dev:rtp-ui` (or `npm run dev`) |
| ELS API | 5001 | `npm run dev:els-api` (or `npm run dev:els`) |
| ELS admin UI | 3200 | `npm run dev:els-ui` (or `npm run dev:els`) |

`npm run dev:all` boots all six Node services under `concurrently` with color-prefixed logs.

### Bootstrap login

Portal creates the initial superadmin from `ADMIN_EMAIL` / `ADMIN_PASSWORD` in `.env`. Default: `admin@revexl.local` / `Admin@2026`.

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
