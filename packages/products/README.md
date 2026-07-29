# @ress/products

Single source of truth for what "a product" is inside RESS. Adding a
product = adding one entry here; every consumer picks it up.

## Consumers

| Consumer | Uses it for |
|---|---|
| Portal | Tile grid on `/dashboard` |
| ELS | Refactored `products/catalog.js` reads from here (P1) |
| RTP | `Product × Tier → Track[]` mapping key (P4) |
| MarketForge Partner extension | `Partner.productsAuthorized[]` validation (P7) |
| Content Suite | Tenant filters (via `@rxl/content-sdk`) |

## What's here in P0 vs what P1 adds

- **P0 (now):** identifier, displayName, status, tagline, brand color.
  Enough for tile rendering.
- **P1 (with ELS refactor):** tiers, module catalog per tier, price
  points, key prefixes, deployment modes — the full shape from
  `ancorh/license-server/src/products/catalog.js`.
