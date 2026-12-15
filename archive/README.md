# Archive

Code parked out of the build for the next release. Nothing here is compiled, linted, type-checked or tested (the folder is outside `src/` and `e2e/`). Files were moved with `git mv`, so `git log --follow <file>` keeps history.

## What is here

| Archived path | Original path |
|---|---|
| `content-scripts/dynamics-helper.js` | `src/content-scripts/dynamics-helper.js` (Dynamics CRM case-list/detail scraper, timeline tools) |
| `content-scripts/zendesk-scraper.js` | `src/content-scripts/zendesk-scraper.js` (Zendesk filter-view scraper) |
| `diagnostics/` | `src/diagnostics/` (selector-health + capture content script, built to `content-scripts/diagnostics.js`) |
| `popup/components/ScraperDiagnostics.*` | `src/popup/components/` (Settings → Scraper health) |
| `shared/utils/{captureFormat,captureSanitizer,scraperHealth}.*`, `captureAllowedLabels.json` | `src/shared/utils/` |
| `shared/types/zendesk.ts`, `shared/types/cases-data.ts` (`CaseData`) | `src/shared/types/` (`CaseData` came from `cases.ts`) |
| `__tests__/` | `src/__tests__/` (capture-check, capture-roundtrip, dynamics-user-name) |
| `scripts/capture-check.js` | `scripts/` (`npm run capture:check`) |
| `e2e/replay-zendesk.e2e.ts`, `e2e/replay/` | `e2e/` (Zendesk fixture replay, skeleton helpers) |

## What changed in the live code

- `src/manifest.json`: removed the diagnostics, Dynamics and Zendesk content-script entries (KB auto sign-in stays).
- `webpack.config.js`: removed the `content-scripts/diagnostics` entry. `package.json`: removed `capture:check`.
- `Cases.tsx` and `Dashboard.tsx` read only `socrataCaseList`. Removed with the scrapers: the Zendesk/CRM source chips, the stale-cases accordion and `staleCasesHours` control, and the live open-case counts from the CRM dashboard (`dynamicsOpenCaseCounts`). `dashboardCases.ts` no longer takes scraped inputs; the old three-source version is in git history (before this change).
- `App.tsx`: removed Settings → Scraper health.
- Storage keys the scrapers wrote are no longer read; existing values stay in users' storage.

## Restoring

1. `git mv` the files back to the original paths above.
2. Re-add the three content-script entries to `src/manifest.json` (diagnostics first, `document_start`, `all_frames`) and the webpack entry `'content-scripts/diagnostics': './src/diagnostics/index.ts'`; re-add `"capture:check": "node scripts/capture-check.js"`.
3. Restore `CaseData` into `src/shared/types/cases.ts` and the Zendesk type; re-add `<ScraperDiagnostics />` to Settings.
4. Restore the three-source `Cases.tsx`, `Dashboard.tsx`, `dashboardCases.ts` (and their tests) from git history before this change.
5. Raw diagnostics captures live in the gitignored `captures-raw/`. Never commit one; run `capture:check` first.

Open work that depended on the scrapers (#26 Dynamics validation, #27 Zendesk validation, #86 / #97 fixture replay, #95 Zendesk ID column) is paused until they return.
