import React, { useEffect, useState } from 'react';
import {
  SCRAPER_PROBES,
  ScraperId,
  buildDiagnosticsExport,
  diagnosticsFilename,
  type DiagnosticsCapture,
} from '@shared/utils/captureFormat';
import { ScraperHealth, scraperHealthKey } from '@shared/utils/scraperHealth';
import { downloadText } from '../utils/download';
import { Alert } from './ui/Alert';
import { Button } from './ui/Button';

const SCRAPER_IDS = Object.keys(SCRAPER_PROBES) as ScraperId[];
const NO_PAGE_MESSAGE =
  'Open a Dynamics, Zendesk or KB page in the active tab, wait for it to load, then try again.';

const formatTime = (iso?: string) => (iso ? new Date(iso).toLocaleString() : 'never');

/** Per-scraper selector health plus a sanitized, shareable capture of the active page. */
export const ScraperDiagnostics: React.FC = () => {
  const [health, setHealth] = useState<Record<string, ScraperHealth>>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    chrome.storage.local.get(SCRAPER_IDS.map(scraperHealthKey)).then((stored) => {
      if (!active) return;
      setHealth(
        Object.fromEntries(
          SCRAPER_IDS.filter((id) => stored[scraperHealthKey(id)]).map((id) => [
            id,
            stored[scraperHealthKey(id)] as ScraperHealth,
          ])
        )
      );
    });
    return () => {
      active = false;
    };
  }, []);

  const exportDiagnostics = async () => {
    setError(null);
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      const response =
        tab?.id === undefined
          ? undefined
          : ((await chrome.tabs.sendMessage(tab.id, { type: 'captureDiagnostics' })) as
              { capture?: DiagnosticsCapture } | undefined);
      if (!response?.capture) {
        setError(NO_PAGE_MESSAGE);
        return;
      }
      downloadText(
        diagnosticsFilename(response.capture),
        JSON.stringify(buildDiagnosticsExport(response.capture), null, 2),
        'application/json'
      );
    } catch {
      setError(NO_PAGE_MESSAGE);
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Shows whether each page scraper still finds what it needs. Export diagnostics saves a
        sanitized capture of the active page (structure only, all text masked) to share for
        analysis.
      </p>
      <ul className="divide-y divide-border rounded-md border border-border">
        {SCRAPER_IDS.map((id) => {
          const h = health[id];
          const failing = h?.failedSinceSuccess ?? [];
          return (
            <li key={id} className="space-y-1 px-3 py-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium">{SCRAPER_PROBES[id].label}</span>
                <span className="text-sm text-muted-foreground">
                  {!h
                    ? 'Not seen yet'
                    : failing.length > 0
                      ? `${failing.length} selector${failing.length === 1 ? '' : 's'} not matching`
                      : h.lastSuccess
                        ? 'Healthy'
                        : 'No match yet'}
                </span>
              </div>
              {h && (
                <p className="text-xs text-muted-foreground">
                  Last success: {formatTime(h.lastSuccess)}
                </p>
              )}
              {failing.length > 0 && (
                <ul className="space-y-0.5">
                  {failing.map((selector) => (
                    <li key={selector}>
                      <code className="text-xs">{selector}</code>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
      {error && <Alert variant="error">{error}</Alert>}
      <Button type="button" onClick={exportDiagnostics}>
        Export diagnostics
      </Button>
    </div>
  );
};
