# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Nacho Request Monitor (MVP Refactor) is a Chrome Extension (Manifest V3) that captures HTTP requests carrying an `X-Socrata-RequestId` response header, stores them per-hostname, and surfaces them in a React popup for debugging Socrata data portals. It also aggregates support-case data (Dynamics CRM, Zendesk, and a direct Socrata SODA API feed) into a unified Cases view.

**This is an in-progress TypeScript/React rewrite of the original extension at `../nacho-request/`.** That sibling repo is vanilla JS with no build step and is the feature-complete reference implementation. This repo is not a superset of it yet — treat `../nacho-request/` as the source of truth for behavior that hasn't been ported here, and read its code before reimplementing a feature so the port matches existing user expectations (storage keys, UX details, edge cases).

## Relationship to `../nacho-request/`

`../nacho-request/` is the feature-complete reference and source of truth for unported behavior. Port status and per-feature list: `docs/port-status.md`.

**Not yet ported — do not assume these exist:** a dedicated options page (retention/denylist live in the popup Settings tab, no `options_ui`); Sumo Logic integration; Calendar and Automate tabs (render "Coming soon" in `src/popup/App.tsx`).

**New here, no original equivalent:** `SocrataCaseService` (SODA API), Zendesk scraping, and the three-source Cases tab (`Cases.tsx`).

When porting, read the original first (`background.js`, `popup/popup.js`, `options/`), then adapt it to this architecture (typed service/component) rather than copying vanilla JS.

## Workflow

Work is issue-driven: log a GitHub issue (templates in `.github/ISSUE_TEMPLATE`), track it on the project board, branch as `<type>/<issue#>-<desc>`, write the failing test first, and open **one PR per issue** with `Closes #N` (squash merge). CI runs type-check, tests and build. Do not commit straight to `main` or bundle unrelated fixes into a PR. Full details: `CONTRIBUTING.md`. Bugs and tasks live on the boards linked there.

- **Commit identity:** author and push with the GitHub noreply address, never the work email in the machine's git config: `git -c user.name=tyler-tyler-support -c user.email=199683003+tyler-tyler-support@users.noreply.github.com commit …`. The merge API can't set an author email, so squash merges from the CLI may pick up the account's default email; check `git log --format='%ae'` after merging.
- **`main` moved under an open PR:** rebase the PR branch onto `main`, re-run `npm test`/type-check, push **that branch only** with `git push --force-with-lease origin <branch>`, wait for CI, then merge. Never force-push `main`.

## Development Setup

```bash
npm install
npm run dev      # webpack --watch, development build
npm run build    # production build
npm run package  # production build + zips dist/ into nacho-request-monitor.zip for distribution
```

Then load `dist/` as an unpacked extension via `chrome://extensions/` → Developer mode → Load unpacked. Webpack copies `src/manifest.json` and `src/content-scripts/` into `dist/` (see `webpack.config.js`); there's no separate copy step to remember.

### Packaging for distribution

`npm run package` builds and zips the *contents* of `dist/` (no `.map` files) into `nacho-request-monitor.zip` (gitignored artifact). Details: `docs/dev-notes.md`.

### Web-page build

`dist-web/index.html` is the popup as a plain page with a chrome shim and demo data (details and gotchas: `src/web/CLAUDE.md`).

```bash
npm test              # jest
npm run test:coverage # jest + coverage floors from jest.config.js (ratchet only); CI runs this
npm run type-check    # tsc --noEmit
npm run lint          # correctness-focused ESLint (no style rules); 0 errors required, CI runs it
npm run test:e2e      # builds dist/ and tests it in Playwright's Chromium (@playwright/test, e2e/; one-line report, trace path on failure; first run: npx playwright install chromium)
git tag vX.Y.Z && git push origin vX.Y.Z   # publishes a release via .github/workflows/release.yml (tag must equal the manifest version)
npm run icons         # regenerate src/assets/icon-{16,32,48,128}.png from scripts/icon-source.png (the original extension's nacho-chip artwork; scripts/generate-icons.js, uses system Chrome)
```

Debugging the service worker and popup works the same as any MV3 extension: `chrome://extensions/` → "service worker" link for the background console; right-click the popup → Inspect for the popup console.

### Chrome DevTools MCP

**The MCP cannot load or inspect this extension** (refuses `chrome://`, `--disable-extensions` default). Use it for the web demo only; verify the real extension with `npm run test:e2e`. Setup gotchas and lock-file fixes: `docs/dev-notes.md`.

## UI and Theming

Use Tyler Forge wrappers (`src/popup/components/ui/`), shadcn + Recharts for charts, Tailwind for layout only. Full conventions and theming rules: `src/popup/CLAUDE.md` (loads when you work there).

## Architecture

Detail: `docs/architecture.md` (read when touching that area). Map:
- `src/background/background.ts` — MV3 service worker (webRequest capture, badge, alarms, `runtime.onMessage`); services in `src/background/services/`. Classification: `parseSocrataRequest()` in `src/shared/utils/socrataRequest.ts`.
- `src/popup/` — React 18 + Redux Toolkit; `App.tsx` owns tabs; tabs are lazy-loaded (give new `import()`s a `webpackChunkName`; heavy libs only from lazy views; `e2e/bundle-size.e2e.ts` enforces budget).
- `src/shared/` — `StorageService` abstraction (prefer in testable code), types, utils.
- `src/content-scripts/` — copied verbatim to `dist/`, registered in `src/manifest.json`; they write storage directly and send no runtime messages (`runtime-messages.test.ts` enforces handlers).

## Storage Keys

Full list: `docs/storage-keys.md`. `chrome.storage.local`: `logs:{hostname}`, `lastSeen:{hostname}`, `dynamicsCaseList`, `zendeskTicketList`, `socrataCaseList`, `theme`, `customThemes`. `chrome.storage.sync`: `retentionDays`, `denylist`, `socrataCaseSettings`, `staleCasesHours`.

## Testing

**Always TDD with Jest**: failing test first in the relevant `*.test.ts(x)`; RTL tests assert behavior, not implementation. Run `npm test` for real counts; `README.md`/`MVP_COMPLETION_SUMMARY.md`/`TEST_RESULTS.md` are stale snapshots.
