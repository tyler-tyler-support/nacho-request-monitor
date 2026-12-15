# Port status vs ../nacho-request/ (moved out of CLAUDE.md)


| | `../nacho-request/` (original) | This repo (refactor) |
|---|---|---|
| Stack | Vanilla JS/CSS, no build | TypeScript, React 18, Redux Toolkit, Tailwind, Webpack 5, Jest |
| Structure | Flat `popup/`, `options/`, `content-scripts/` | Modular `src/{background,popup,shared}` with a storage abstraction layer |
| Status | Feature-complete, shipped | Partial port + some new/replacement functionality (see below) |

**Ported and working here:** request capture/filtering, popup Requests table with sorting/filtering, duration + timeline graphs, cookie/CSRF footer, KB auto-signin content script, system status indicator, the toolbar badge (per-tab count of unseen errors, `BadgeService.ts`), JSON import, and export to JSON/CSV (`ExportDialog.tsx`, `src/shared/utils/logExport.ts`; the JSON is re-importable and cookie values are left out unless asked). Import JSON (`parseLogsImport`) reads this app's export and also the original extension's export (a plain array of rows, grouped by hostname, third-party rows skipped, missing fields derived).

**Not yet ported from the original — do not assume these exist:**
- A dedicated options page (the original has `options/options.html`; here retention and the denylist are edited in the popup's Settings tab, `CaptureSettings.tsx`, and there is no `options_ui`)
- Sumo Logic integration (credentials UI, proxy server, log deep-link)
- Calendar and Automate tabs — present in the sidebar/nav but render literal "Coming soon" placeholders in `src/popup/App.tsx`

**New in this repo, no equivalent in the original:**
- `SocrataCaseService` — fetches case data directly from the `informatics.data.socrata.com` SODA API (no page-scraping required). Toggled from the in-popup Settings tab, refreshed via a `chrome.alarms` job.
- The Cases tab and Dashboard read only the Socrata feed — see `src/popup/components/Cases.tsx`.

**Parked in `archive/` (not shipped):** the Dynamics CRM scraper (ported from the original) and the new Zendesk scraper, plus the scraper-diagnostics tooling. See `archive/README.md`.

When asked to "finish the refactor" or port a specific feature, check the original's implementation first (`../nacho-request/background.js`, `../nacho-request/popup/popup.js`, `../nacho-request/options/`), then adapt it to this repo's architecture rather than redesigning it from scratch.

