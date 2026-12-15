# Storage keys (moved out of CLAUDE.md)


**`chrome.storage.local`**
- `logs:{hostname}` — request log entries for that hostname, newest first
- `lastSeen:{hostname}` — epoch ms the popup last showed that host's logs; the toolbar badge counts errors (status >= 400) newer than this
- `socrataCaseList` — cases fetched from the Socrata SODA API
- `casesSortBy` — Cases tab group-by preference
- `customThemes` — user-defined popup themes
- `lastSeenSession`, `lastSeenCsrf` — cookie footer's last-copied values
- `theme` — active theme name

**`chrome.storage.sync`**
- `retentionDays` (default 7), `denylist` (array of lower-case hostnames; both edited in Settings → Capture)
- `socrataCaseSettings` — `{enabled, refreshInterval, apiEndpoint, lastFetch}`
- `kbAutoLoginEnabled` — KB content-script toggle

Keys written only by the archived scrapers (`dynamicsCaseList`, `zendeskTicketList`, `dynamicsCases`, `dynamicsOpenCaseCounts`, `currentUserName`, `crmSectionLayout`, `scraperHealth:*`, sync `staleCasesHours`, `hideAutomatedTimelineEntries`, `enableSectionReordering`) are no longer read or written; see `archive/README.md`. Existing values are left in place.
