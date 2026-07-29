# @ress/clients

Every external system RESS talks to lives behind a factory here.
Concentrating them = one place to swap base URLs / auth / retry policy,
one place to mock in tests.

## Clients + phases

| Factory | External system | First real use |
|---|---|---|
| `createContentClient` | Content Suite (`c:\rxl-content`) via `@rxl/content-sdk` shape | P2 — Portal SSO into DocVault/AssetForge |
| `createMarketForgeClient` | MarketForge (`c:\marketforge`) | P2 — Portal SSO handoff; P7 — MF Partner extension APIs |
| `createZoomClient` | Zoom S2S OAuth | P6 — RTP live sessions |
| `createTeamsClient` | Microsoft Graph (Teams) | P6 — RTP live sessions |

Every factory follows the same shape: `create<Name>Client(opts)` returns
an object with a `_config` (for tests + diagnostics) and methods added
in the phase that first needs them.
