import type { SelectorProbeResult } from './captureFormat';

export const SCRAPER_HEALTH_KEY = 'scraperHealth';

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
  now: string
): ScraperHealth {
  const matched = results.filter((r) => r.matches > 0).map((r) => r.selector);
  const failed = results.filter((r) => r.matches === 0).map((r) => r.selector);
  const success = primary.some((p) => matched.includes(p));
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
