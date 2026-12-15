# Storage keys (moved out of CLAUDE.md)


**`chrome.storage.local`**
- `logs:{hostname}` — request log entries for that hostname, newest first
- `lastSeen:{hostname}` — epoch ms the popup last showed that host's logs; the toolbar badge counts errors (status >= 400) newer than this
- `dynamicsCaseList` — cases scraped from Dynamics CRM
- `zendeskTicketList` — tickets scraped from Zendesk
- `socrataCaseList` — cases fetched from the Socrata SODA API
- `dynamicsCases` — legacy per-visit case storage written by `dynamics-helper.js`, not read by the Cases tab
- `casesSortBy` — Cases tab group-by preference
- `currentUserName`, `crmSectionLayout` — Dynamics content-script state
- `customThemes` — user-defined popup themes
- `lastSeenSession`, `lastSeenCsrf` — cookie footer's last-copied values
- `theme` — active theme name
- `scraperHealth:{dynamics|zendesk|kb}` — one key per scraper, `{lastChecked, lastSuccess, matched, failed, failedSinceSuccess}`, written by `content-scripts/diagnostics.js`, shown in Settings → Scraper health

**`chrome.storage.sync`**
- `retentionDays` (default 7), `denylist` (array of lower-case hostnames; both edited in Settings → Capture)
- `socrataCaseSettings` — `{enabled, refreshInterval, apiEndpoint, lastFetch}`
- `staleCasesHours` (default 48) — Cases tab staleness threshold
- `hideAutomatedTimelineEntries`, `enableSectionReordering`, `kbAutoLoginEnabled` — Dynamics/KB content-script toggles

