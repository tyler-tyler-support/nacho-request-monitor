# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Nacho Request Monitor (MVP Refactor) is a Chrome Extension (Manifest V3) that captures HTTP requests carrying an `X-Socrata-RequestId` response header, stores them per-hostname, and surfaces them in a React popup for debugging Socrata data portals. It also aggregates support-case data (Dynamics CRM, Zendesk, and a direct Socrata SODA API feed) into a unified Cases view.

**This is an in-progress TypeScript/React rewrite of the original extension at `../nacho-request/`.** That sibling repo is vanilla JS with no build step and is the feature-complete reference implementation. This repo is not a superset of it yet — treat `../nacho-request/` as the source of truth for behavior that hasn't been ported here, and read its code before reimplementing a feature so the port matches existing user expectations (storage keys, UX details, edge cases).

## Relationship to `../nacho-request/`

| | `../nacho-request/` (original) | This repo (refactor) |
|---|---|---|
| Stack | Vanilla JS/CSS, no build | TypeScript, React 18, Redux Toolkit, Tailwind, Webpack 5, Jest |
| Structure | Flat `popup/`, `options/`, `content-scripts/` | Modular `src/{background,popup,shared}` with a storage abstraction layer |
| Status | Feature-complete, shipped | Partial port + some new/replacement functionality (see below) |

**Ported and working here:** request capture/filtering, popup Requests table with sorting/filtering, duration + timeline graphs, cookie/CSRF footer, KB auto-signin content script, Dynamics CRM case scraping content script, Zendesk ticket scraping content script, system status indicator, JSON import.

**Not yet ported from the original — do not assume these exist:**
- Options page (original has a dedicated `options/options.html`; this repo has no `options_ui` and no denylist-editing UI, though `background.ts` still reads a `denylist` setting)
- Export to JSON/CSV
- Badge counter (unseen-error count on the extension icon)
- Sumo Logic integration (credentials UI, proxy server, log deep-link)
- Calendar and Automate tabs — present in the sidebar/nav but render literal "Coming soon" placeholders in `src/popup/App.tsx`
- `RequestTable.tsx` exists in `src/popup/components/` but is dead code — `RequestsView.tsx` reimplements the table inline and is what's actually rendered

**New in this repo, no equivalent in the original:**
- `SocrataCaseService` — fetches case data directly from the `informatics.data.socrata.com` SODA API (no page-scraping required). Toggled from the in-popup Settings tab, refreshed via a `chrome.alarms` job.
- Zendesk ticket scraping (`zendesk-scraper.js`) and its `ZendeskTicket` type — the original only scrapes Dynamics CRM.
- The Cases tab now merges three independent sources (Dynamics, Zendesk, Socrata) into one grouped/filterable list — see `src/popup/components/Cases.tsx`.

When asked to "finish the refactor" or port a specific feature, check the original's implementation first (`../nacho-request/background.js`, `../nacho-request/popup/popup.js`, `../nacho-request/options/`), then adapt it to this repo's architecture rather than redesigning it from scratch.

## Workflow

Work is issue-driven: log a GitHub issue (templates in `.github/ISSUE_TEMPLATE`), track it on the project board, branch as `<type>/<issue#>-<desc>`, write the failing test first, and open **one PR per issue** with `Closes #N` (squash merge). CI runs type-check, tests and build. Do not commit straight to `main` or bundle unrelated fixes into a PR. Full details: `CONTRIBUTING.md`. Bugs and tasks live on the boards linked there.

- **Commit identity:** author and push with the GitHub noreply address, never the work email in the machine's git config: `git -c user.name=tyler-tyler-support -c user.email=199683003+tyler-tyler-support@users.noreply.github.com commit …`. The merge API can't set an author email, so squash merges from the CLI may pick up the account's default email; check `git log --format='%ae'` after merging.
- **`main` moved under an open PR:** rebase the PR branch onto `main`, re-run `npm test`/type-check, push **that branch only** with `git push --force-with-lease origin <branch>`, wait for CI, then merge. Never force-push `main`.
- **Wiki:** it is a separate repo (`nacho-request-monitor.wiki.git`, branch `master`) that only exists after the first page is created in the GitHub UI. Clone it, edit, and push with the same noreply identity.

## Development Setup

```bash
npm install
npm run dev      # webpack --watch, development build
npm run build    # production build
npm run package  # production build + zips dist/ into nacho-request-monitor.zip for distribution
```

Then load `dist/` as an unpacked extension via `chrome://extensions/` → Developer mode → Load unpacked. Webpack copies `src/manifest.json` and `src/content-scripts/` into `dist/` (see `webpack.config.js`); there's no separate copy step to remember.

### Packaging for distribution

`webpack.config.js` sets `devtool: 'cheap-module-source-map'` unconditionally, so every build — dev or production — writes `.map` files into `dist/` (`popup.js.map` alone is ~2.3 MB, dwarfing the ~900 KB `popup.js` it maps). Those maps are worth keeping in `dist/` for local debugging of a "production" build via `chrome://extensions/` → service worker/popup inspect, but they have no reason to ship — end users' browsers never load them.

`npm run package` handles this: it runs `npm run build`, then zips the *contents* of `dist/` (not the `dist/` folder itself, so `manifest.json` lands at the zip root as the Chrome Web Store expects) into `nacho-request-monitor.zip` at the repo root, excluding `*.map` files. That zip is what you'd upload to the Web Store or hand off for distribution — load `dist/` directly (unpacked) for day-to-day development instead. `*.zip` is gitignored; treat it as a build artifact, not something to commit.

### Web-page build (no extension install)

`npm run build` / `npm run dev` also emit `dist-web/index.html` (`npm run build:web` builds just this target; `.github/workflows/pages.yml` deploys it to GitHub Pages on every push to `main`) (gitignored, not part of the extension zip): the same popup UI as a normal page, openable via `file://`. `src/web/chromeShim.ts` stubs `chrome.storage` (localStorage-backed, `nacho-web:*` keys), `tabs`, `cookies`, `alarms`, `runtime` and seeds demo logs/cases from `src/web/seedData.ts`; it never overrides a real `chrome.storage`. Demo data is seeded once per browser: after changing `seedData.ts`, run `localStorage.clear()` on the page and reload to see it. Use it for visual checks with chrome-devtools MCP, which can't load unpacked extensions. Background service worker and content scripts don't run there, so data is demo-only. If the popup starts using a new `chrome.*` API, add a stub to the shim (test first in `chromeShim.test.ts`).

```bash
npm test              # jest
npm run test:coverage
npm run type-check    # tsc --noEmit
npm run lint
npm run test:e2e      # builds dist/ and smoke-tests it in real Chrome (puppeteer-core, e2e/)
```

Debugging the service worker and popup works the same as any MV3 extension: `chrome://extensions/` → "service worker" link for the background console; right-click the popup → Inspect for the popup console.

### Chrome DevTools MCP

**The MCP cannot load or inspect this extension.** It refuses `chrome://` URLs (so no `chrome://extensions/` reload) and, in practice, never loaded the unpacked `dist/` even with the flag below. Use it for the web demo (`dist-web/index.html`, see above). To verify the **real** extension (popup at 800px, service worker, CSP, console errors), use `npm run test:e2e` (`e2e/`, `puppeteer-core` driving system Chrome with `enableExtensions`), or Chrome DevTools Protocol `Extensions.loadUnpacked` with `--enable-unsafe-extension-debugging`; Chrome 137+ ignores `--load-extension`. Keep `puppeteer-core` on **24.x**: 25+ is ESM-only and Jest (CommonJS) can't load it. Known, tracked console noise is allow-listed in `e2e/browser.ts` (remove the entry when its issue is fixed).

The MCP has one setup gotcha that will silently break browser work if missed:

- **`--disable-extensions` is on by default.** The MCP server launches Chrome with this flag for isolation, which means an unpacked extension will not load at all through it until overridden. Fix: add `--ignoreDefaultChromeArg=--disable-extensions` to the server's args in `~/.claude/mcp.json`:
  ```json
  {
    "mcpServers": {
      "chrome-devtools": {
        "command": "npx",
        "args": ["chrome-devtools-mcp@latest", "--ignoreDefaultChromeArg=--disable-extensions"]
      }
    }
  }
  ```
  This requires a Claude Code restart to take effect.
- **Never run Claude Code with `sudo`** — the MCP Chrome profile at `~/.cache/chrome-devtools-mcp/chrome-profile/` is owned by the regular user, and running as root causes permission conflicts and "browser already running" failures.
- If you hit a stuck/locked browser ("already running" errors), clear stale lock files before retrying:
  ```bash
  rm -f ~/.cache/chrome-devtools-mcp/chrome-profile/Singleton{Lock,Cookie,Socket}
  ```

(Source: `../nacho-request/CHROME_DEVTOOLS_MCP_NOTES.md`, documented 2026-08-07.)

## UI Component Conventions

- **Use Tyler Forge (`@tylertech/forge` web components) for UI.** Thin React wrappers live in `src/popup/components/ui/` (`Button`, `IconButton`, `TextField`, `SelectField`, `Switch`, `Card`, `Dialog`, `Tabs`, `Badge`, `Alert`, `Table`). Check there before writing new markup; add a wrapper (test first, see `forge-ui.test.tsx` / `forge-controls.test.tsx`) rather than using raw `<button>`/`<input>`/`<select>` in views. Wrappers keep a native control inside the Forge host where Forge expects one, so RTL queries by role/label keep working.
- Forge components are registered via side-effect imports in `src/popup/forge.ts` (only import what is used; bundle size matters). Forge CSS is imported in `src/popup/index.tsx`. Forge isn't loaded under Jest — elements are plain unknown tags there.
- `@tylertech/forge-react` is deliberately not used (archived, ESM-only, breaks ts-jest). Create elements with `React.createElement('forge-…')`; pass booleans as `''` or omit; custom events via `useForgeEvent`.
- **Collapsible rows use `Disclosure`** (`forge-expansion-panel` + `forge-open-icon`), not a `Button` — `forge-button` centers its content, so `flex justify-between` classes on it do nothing. **Card padding uses `<Card padding="sm|md|lg">`**, not Tailwind `p-*` (those pad the `forge-card` host *outside* its border); `style.backgroundColor` on `Card` is mapped to `--forge-card-background`. `flex`/`grid` on a `Card` host doesn't lay out its children — wrap them in a div.
- Tailwind remains for layout/spacing only. Gaps with no Forge equivalent (e.g. theme swatch tiles, native `type=color`/`type=file` inputs) stay native.
- **Always use shadcn + Recharts for charting.** Forge has no charts; `src/popup/components/ui/chart.tsx` (shadcn `ChartContainer`/`ChartTooltip` over Recharts) is used by `Dashboard.tsx`, `RequestDurationGraph.tsx`, `RequestTimelineGraph.tsx`. New charts follow that pattern.

## Theming

- Themes are generated by `generateTheme()` (`utils/themeColors.ts`) into shadcn-style CSS variables. `globals.css` maps every `--forge-theme-*` token onto those variables, so Forge components follow every theme automatically — if you add a variable to `generateTheme`, check the Forge mapping too (`__tests__/forge-theme.test.ts`).
- When adding or changing a theme, analyze everything an existing theme changes (all CSS variables/colors, charts, etc.) and apply that full set as the standard for every theme

## Architecture

### Background service worker — `src/background/background.ts`
Single-file service worker (entry point `src/background/index.ts` just imports it). Responsibilities:
- `chrome.webRequest.onBeforeRequest` — records request start times for duration calculation
- `chrome.webRequest.onBeforeSendHeaders` — captures cookies per domain (`_frontend_session`, `socrata-csrf-token`)
- `chrome.webRequest.onCompleted` — the actual capture logic: same-hostname check against the active tab, denylist check, requires `X-Socrata-RequestId` response header, parses API version/resource type/operation/format/error category from the URL, then calls `addLogForDomain`
- `chrome.alarms` — daily `purgeOldLogs` job and (if enabled) `refreshSocrataCases` job
- `chrome.runtime.onMessage` — currently only handles `{type: 'refreshSocrataCases'}` (manual refresh button in Settings)

Note: `src/content-scripts/dynamics-helper.js` sends a `mergeCaseData` message via `chrome.runtime.sendMessage`, but `background.ts` has no listener for it — that message is currently a no-op. It's harmless because the content script also writes `dynamicsCaseList` directly to `chrome.storage.local`, which is what the UI actually reads.

`RequestMonitor.ts` and `SocrataCaseService.ts` under `src/background/services/` are separately testable services; `RequestMonitor` duplicates most of the parsing logic that also lives inline in `background.ts` — check both when changing request-parsing behavior, since `background.ts` (not `RequestMonitor`) is what actually runs in the service worker.

### Popup — `src/popup/`
React 18 + Redux Toolkit. `App.tsx` owns tab state (`dashboard | requests | api | tools | cases | calendar | automate | settings`) and renders the sidebar (labelled in fullscreen/tab mode, compact icon-only in the 800px popup) plus the active tab's component:

- **Dashboard** (`Dashboard.tsx`) — Recharts-based stats/trends, currently driven off `socrataCaseList` only
- **Requests** (`RequestsView.tsx` + `FilterPanel.tsx`) — the ported core feature; Redux-backed filtering/sorting via `logsSlice.ts`
- **API** (`ApiExplorer.tsx`, `ApiTroubleshooting.tsx`, `JsonViewer.tsx`) — ad-hoc request tool + pre-configured internal API calls
- **Tools** (`Tools.tsx`) — DCAT-US validator and dataset lister utilities
- **Cases** (`Cases.tsx`) — unified Dynamics/Zendesk/Socrata case list, see below
- **Calendar / Automate** — placeholders, not implemented
- **Settings** — inline in `App.tsx` (not a separate route/page); theme picker + Socrata case integration toggle only. No denylist or retention UI yet.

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

## Storage Keys

**`chrome.storage.local`**
- `logs:{hostname}` — request log entries for that hostname, newest first
- `dynamicsCaseList` — cases scraped from Dynamics CRM
- `zendeskTicketList` — tickets scraped from Zendesk
- `socrataCaseList` — cases fetched from the Socrata SODA API
- `dynamicsCases` — legacy per-visit case storage written by `dynamics-helper.js`, not read by the Cases tab
- `casesSortBy` — Cases tab group-by preference
- `currentUserName`, `crmSectionLayout` — Dynamics content-script state
- `customThemes` — user-defined popup themes
- `lastSeenSession`, `lastSeenCsrf` — cookie footer's last-copied values
- `theme` — active theme name

**`chrome.storage.sync`**
- `retentionDays` (default 7), `denylist` (array, no UI to edit it currently)
- `socrataCaseSettings` — `{enabled, refreshInterval, apiEndpoint, lastFetch}`
- `staleCasesHours` (default 48) — Cases tab staleness threshold
- `hideAutomatedTimelineEntries`, `enableSectionReordering`, `kbAutoLoginEnabled` — Dynamics/KB content-script toggles

## Testing

**Always use TDD with Jest.** Write the failing test in the relevant `*.test.ts`/`*.test.tsx` file before writing the implementation, then implement until it's green. This is how the existing suite was built (see `RequestMonitor.test.ts`, `logsSlice.test.ts`, `formatters.test.ts`) and it's the expected workflow for new background services, Redux slices, and utilities alike. Component tests use React Testing Library (`@testing-library/react`) — test behavior (what the user sees/does), not implementation details.

Run `npm test` for the current pass/fail count rather than trusting any number in `README.md`/`MVP_COMPLETION_SUMMARY.md`/`TEST_RESULTS.md` — those were written at earlier MVP milestones and are already stale relative to the current test suite. Treat those three files as historical snapshots, not current status.

## Common Development Tasks

- **Change request filtering/parsing** — edit `chrome.webRequest.onCompleted` handler and `parseSocrataRequest()` in `src/background/background.ts`. If you also touch `RequestMonitor.ts`, keep both in sync or note the drift.
- **Add a Cases source** — follow the `SocrataCase`/`ZendeskTicket` pattern: define a type in `src/shared/types/`, populate a `*List` storage key, then extend the `CombinedItem` union and rendering branches in `Cases.tsx`.
- **Port a feature from the original** — read the corresponding code in `../nacho-request/` first (`background.js` for capture/storage logic, `popup/popup.js` for UI behavior, `options/` for settings), then implement it as a typed service/component here rather than copying the vanilla JS directly.
