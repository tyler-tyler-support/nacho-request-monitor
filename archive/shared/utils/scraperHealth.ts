import type { SelectorProbeResult } from './captureFormat';

/** One key per scraper, so writes for different scrapers can never overwrite each other. */
export const scraperHealthKey = (scraper: string) => `scraperHealth:${scraper}`;

/** A failure within this long of a success is ignored: another frame of the page is healthy. */
export const HEALTH_GRACE_MS = 70_000;

export interface ScraperHealth {
  lastChecked: string;
  /** Last time any primary selector matched. */
  lastSuccess?: string;
  matched: string[];
  failed: string[];
  /** Selectors that matched nothing in any check since `lastSuccess`. */
  failedSinceSuccess: string[];
}

/** Fold one probe pass into the stored health. Success = any primary selector matched. */
export function updateHealth(
  prev: ScraperHealth | undefined,
  results: SelectorProbeResult[],
  primary: string[],
  now: string,
  graceMs = 0
): ScraperHealth {
  const matched = results.filter((r) => r.matches > 0).map((r) => r.selector);
  const failed = results.filter((r) => r.matches === 0).map((r) => r.selector);
  const success = primary.some((p) => matched.includes(p));
  if (!success && prev?.lastSuccess && Date.parse(now) - Date.parse(prev.lastSuccess) < graceMs) {
    return { ...prev, lastChecked: now };
  }
  const failedSinceSuccess = success
    ? []
    : Array.from(new Set([...(prev?.failedSinceSuccess ?? []), ...failed]));
  return {
    lastChecked: now,
    lastSuccess: success ? now : prev?.lastSuccess,
    matched,
    failed,
    failedSinceSuccess,
  };
}
