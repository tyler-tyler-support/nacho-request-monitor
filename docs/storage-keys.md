# Storage keys (moved out of CLAUDE.md)


**`chrome.storage.local`**
- `logs:{hostname}` — request log entries for that hostname, newest first
- `lastSeen:{hostname}` — epoch ms the popup last showed that host's logs; the toolbar badge counts errors (status >= 400) newer than this
- `socrataCaseList` — cases fetched from the Socrata SODA API
- `casesSortBy` — Cases tab group-by preference
- `lastSeenSession`, `lastSeenCsrf` — cookie footer's last-copied values
- `bridgeToToolbox` — set `false` to stop pushing the Socrata login to the local Toolbox portal (default on, no UI; see `ToolboxBridge.ts`)

**`chrome.storage.sync`**
- `retentionDays` (default 7), `denylist` (array of lower-case hostnames; both edited in Settings → Capture)
- `socrataCaseSettings` — `{enabled, refreshInterval, apiEndpoint, lastFetch}`
- `kbAutoLoginEnabled` — KB content-script toggle

Keys written only by the archived scrapers (`dynamicsCaseList`, `zendeskTicketList`, `dynamicsCases`, `dynamicsOpenCaseCounts`, `currentUserName`, `crmSectionLayout`, `scraperHealth:*`, sync `staleCasesHours`, `hideAutomatedTimelineEntries`, `enableSectionReordering`) are no longer read or written; see `archive/README.md`. Existing values are left in place.

**Removed (ignored, not migrated):** `theme`, `customThemes` (theming was removed in #81).
