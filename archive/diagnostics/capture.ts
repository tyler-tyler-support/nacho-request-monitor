/**
 * Diagnostics content script logic: buffers console errors, answers capture
 * requests from the popup, and records selector health. Injected into every
 * frame of the supported sites so Dynamics iframes are covered; a frame only
 * answers when something matched in it.
 */
import {
  DiagnosticsCapture,
  SCRAPER_PROBES,
  buildCapture,
  detectScraper,
  probeSelectors,
} from '../shared/utils/captureFormat';
import {
  HEALTH_GRACE_MS,
  ScraperHealth,
  scraperHealthKey,
  updateHealth,
} from '../shared/utils/scraperHealth';

export const CAPTURE_MESSAGE = 'captureDiagnostics';
const MAX_BUFFERED_ERRORS = 20;
const REQUEST_INITIATORS = ['fetch', 'xmlhttprequest'];

interface CaptureWindow {
  document: Document;
  location: { href: string };
  console: Pick<Console, 'error' | 'warn'>;
  performance: { getEntriesByType(type: string): unknown[] };
  top: unknown;
}

interface CaptureChrome {
  runtime: {
    onMessage: {
      addListener(
        l: (msg: unknown, sender: unknown, send: (r: unknown) => void) => boolean | void
      ): void;
    };
  };
  storage: {
    local: {
      get(key: string): Promise<Record<string, unknown>>;
      set(items: Record<string, unknown>): Promise<void>;
    };
  };
}

export interface CaptureResponse {
  capture: DiagnosticsCapture;
}

function safeString(value: unknown): string {
  try {
    return String(value);
  } catch {
    return '[unprintable]';
  }
}

export function installCapture(win: CaptureWindow, chromeApi: CaptureChrome) {
  const errors: string[] = [];

  (['error', 'warn'] as const).forEach((level) => {
    const original = win.console[level].bind(win.console);
    win.console[level] = (...args: unknown[]) => {
      try {
        errors.push(args.map(safeString).join(' '));
        if (errors.length > MAX_BUFFERED_ERRORS) errors.shift();
      } catch {
        // Diagnostics must never break the page's own logging.
      }
      original(...args);
    };
  });

  const requests = () =>
    (win.performance.getEntriesByType('resource') as Record<string, unknown>[])
      .filter((e) => REQUEST_INITIATORS.includes(String(e.initiatorType)))
      .map((e) => ({ url: String(e.name), status: Number(e.responseStatus ?? 0) }));

  const probe = () => {
    const scraper = detectScraper(win.location.href);
    if (!scraper) return null;
    const results = probeSelectors(win.document, SCRAPER_PROBES[scraper].selectors);
    return { scraper, results, anyMatch: results.some((r) => r.matches > 0) };
  };

  chromeApi.runtime.onMessage.addListener((msg, _sender, send) => {
    if ((msg as { type?: string } | null)?.type !== CAPTURE_MESSAGE) return false;
    const p = probe();
    if (!p || !p.anyMatch) return false;
    const response: CaptureResponse = {
      capture: buildCapture({
        scraper: p.scraper,
        doc: win.document,
        url: win.location.href,
        errors,
        requests: requests(),
      }),
    };
    send(response);
    return false;
  });

  const checkHealth = async (now: Date = new Date()) => {
    const p = probe();
    if (!p) return;
    if (!p.anyMatch && (win.top !== win || !SCRAPER_PROBES[p.scraper].reportsFailures)) return;
    const key = scraperHealthKey(p.scraper);
    const stored = await chromeApi.storage.local.get(key);
    const next = updateHealth(
      stored[key] as ScraperHealth | undefined,
      p.results,
      SCRAPER_PROBES[p.scraper].primary,
      now.toISOString(),
      HEALTH_GRACE_MS
    );
    await chromeApi.storage.local.set({ [key]: next });
  };

  return { checkHealth };
}
