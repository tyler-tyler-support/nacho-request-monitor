# Architecture (moved out of CLAUDE.md)


### Background service worker — `src/background/background.ts`
Single-file service worker (entry point `src/background/index.ts` just imports it). Responsibilities:
- `chrome.webRequest.onBeforeRequest` — records request start times for duration calculation
- `chrome.webRequest.onBeforeSendHeaders` — captures cookies per domain (`_frontend_session`, `socrata-csrf-token`)
- `chrome.webRequest.onCompleted` — the actual capture logic: same-hostname check against the active tab, denylist check, requires `X-Socrata-RequestId` response header, parses API version/resource type/operation/format/error category from the URL, then calls `addLogForDomain`
- `chrome.action` badge — `updateBadgeForTab()` sets each tab's unseen-error count (logic in `services/BadgeService.ts`); refreshed from `tabs.onUpdated` and a `storage.onChanged` listener for `logs:`/`lastSeen:` keys and the denylist
- `chrome.alarms` — daily `purgeOldLogs` job and (if enabled) `refreshSocrataCases` job
- `chrome.runtime.onMessage` — currently only handles `{type: 'refreshSocrataCases'}` (manual refresh button in Settings)

Content scripts write `dynamicsCaseList` / `zendeskTicketList` straight to `chrome.storage.local` (what the UI reads) and send no runtime messages; `src/__tests__/runtime-messages.test.ts` fails if any `sendMessage({ type })` lacks a handler in `background.ts`.

`RequestMonitor.ts` and `SocrataCaseService.ts` under `src/background/services/` are separately testable services. Request classification (API version, resource type, operation, format, error category) lives in one shared function, `parseSocrataRequest()` in `src/shared/utils/socrataRequest.ts`, used by both `background.ts` (what runs in the service worker) and `RequestMonitor`, so the tested code is the shipped code.

### Popup — `src/popup/`
React 18 + Redux Toolkit. `App.tsx` owns tab state (`dashboard | requests | api | tools | cases | calendar | automate | settings`) and renders the sidebar (labelled in fullscreen/tab mode, compact icon-only in the 800px popup) plus the active tab's component:

- **Dashboard** (`Dashboard.tsx`) — Recharts-based stats/trends over all three sources (`socrataCaseList`, scraped `dynamicsCaseList`, `zendeskTicketList`), unified and de-duplicated by `buildDashboardCases()` in `src/shared/utils/dashboardCases.ts`, with CRM/Zendesk source chips
- **Requests** (`RequestsView.tsx` + `FilterPanel.tsx`) — the ported core feature; Redux-backed filtering/sorting via `logsSlice.ts`
- **API** (`ApiExplorer.tsx`, `ApiTroubleshooting.tsx`, `JsonViewer.tsx`) — ad-hoc request tool + pre-configured internal API calls
- **Tools** (`Tools.tsx`) — DCAT-US validator and dataset lister utilities
- **Cases** (`Cases.tsx`) — unified Dynamics/Zendesk/Socrata case list, see below
- **Calendar / Automate** — placeholders, not implemented
- **Settings** — inline in `App.tsx` (not a separate route/page); theme picker, Capture settings (log retention days, ignored-hostname list: `CaptureSettings.tsx`) and the Socrata case integration toggle.

**Code splitting:** `App.tsx` lazy-loads the Dashboard, API, Tools, Cases and Roadmap tabs (`React.lazy` inside one `Suspense`), and `RequestsView` lazy-loads the duration graph, so Recharts (~330 KB with d3) and the JSON viewer stay out of the first load (initial `popup.js` 1.58 MB -> 1.01 MB). `e2e/bundle-size.e2e.ts` fails if `popup.js` exceeds its budget or the split disappears. Import heavy libraries only from lazy views, and give new `import()`s a `webpackChunkName`.

Redux store (`store/index.ts`, `store/slices/logsSlice.ts`) holds the current domain's logs, filters, and sort config. `useLogs.ts` bridges `chrome.storage.local` to Redux (loads `logs:{domain}`, listens for `chrome.storage.onChanged`, discovers available domains by scanning all storage keys prefixed `logs:`).

### Shared — `src/shared/`
- `services/StorageService.ts` — `IStorageService` interface with `ChromeStorageService` (real) and `MockStorageService` (in-memory, for tests) implementations. Prefer this abstraction in new testable code; `background.ts` itself talks to `chrome.storage` directly rather than through this service.
- `types/` — `LogEntry.ts` (request log shape), `cases.ts` (`CaseData`, Dynamics-sourced), `zendesk.ts` (`ZendeskTicket`), `socrata.ts` (`SocrataCase`, `SocrataCaseSettings`, `SocrataApiRow`)
- `utils/formatters.ts`, `utils/domain.ts` — date/duration formatting, hostname helpers

### Content scripts — `src/content-scripts/`
Copied verbatim into `dist/` by webpack; registered in `src/manifest.json`.
- `dynamics-helper.js` (~2,800 lines) — scrapes `tylertech.crm.dynamics.com` case list/detail pages, writes `dynamicsCaseList` to `chrome.storage.local`, plus CRM page customizations (timeline filtering, section drag-reorder)
- `zendesk-scraper.js` — scrapes `socrata.zendesk.com/agent/filters/*` ticket tables, writes `zendeskTicketList`
- `kb-auto-signin.js` — auto-clicks sign-in on `support.socrata.com` if enabled via `kbAutoLoginEnabled` sync setting


### Scraper diagnostics — `src/diagnostics/`
Unlike the scripts above this one is TypeScript, bundled by webpack to `dist/content-scripts/diagnostics.js` and registered first in `manifest.json` (`document_start`, `all_frames`, same three sites). It buffers `console.error`/`warn` (the scrapers share its isolated world, so their errors are caught), records selector health to `scraperHealth:{scraper}` every 30 s (a failure within 70 s of a success is ignored, so sibling frames do not flap; KB never records absence), and answers a `{ type: 'captureDiagnostics' }` message from the popup (`tabs.sendMessage`, no extra permission). A frame replies only if a probe selector matched in it, so Dynamics iframes answer with the right frame.

Logic lives in `src/shared/utils/`: `captureSanitizer.ts` (default-deny: all text masked unless an exact allow-listed label; only `data-test-id`/`data-testid`/`col-id` values kept (`col-id` is the grid column name the Dynamics scraper keys on); ids scrubbed), `captureFormat.ts` (per-scraper `SCRAPER_PROBES` — keep in sync with the selectors the content scripts use — capture builder, 200 KB cap), `scraperHealth.ts`. The popup side is `ScraperDiagnostics.tsx` (Settings → Scraper health, Export diagnostics). The repo is public: never commit a raw capture; see #85 for the scrub check.

Known limits: export from a Dynamics grid only after its rows have loaded (a capture taken mid-load holds `ms-Shimmer` placeholders and no cell content); element ids/classes are kept as structure (GUIDs, emails and 5+ digit runs scrubbed), so `npm run capture:check` (#85) is the backstop before sharing; an empty Zendesk view reads as "not matching" until a view with tickets is opened; when several frames match, the first to answer supplies the capture.
