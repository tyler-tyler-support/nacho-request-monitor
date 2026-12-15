/** @jest-environment jsdom */
import { installCapture } from './capture';
import { SCRAPER_HEALTH_KEY } from '../shared/utils/scraperHealth';

type Listener = (msg: unknown, sender: unknown, send: (r: unknown) => void) => boolean | void;

const makeChrome = (stored: Record<string, unknown> = {}) => {
  let listener: Listener | undefined;
  const store = { ...stored };
  return {
    api: {
      runtime: { onMessage: { addListener: (l: Listener) => (listener = l) } },
      storage: {
        local: {
          get: jest.fn(async (k: string) => ({ [k]: store[k] })),
          set: jest.fn(async (o: Record<string, unknown>) => void Object.assign(store, o)),
        },
      },
    },
    send: (msg: unknown) => {
      const res = jest.fn();
      listener!(msg, {}, res);
      return res;
    },
    store,
  };
};

const ZD_URL = 'https://socrata.zendesk.com/agent/filters/1';
const makeWin = (url: string, body: string) => {
  const w = {
    document: document.implementation.createHTMLDocument('t'),
    location: { href: url },
    console: { error: jest.fn(), warn: jest.fn() },
    performance: { getEntriesByType: () => [] as unknown[] },
    top: null as unknown,
  };
  w.document.body.innerHTML = body;
  w.top = w;
  return w;
};

const ROWS =
  '<table><tbody data-test-id="generic-table-body"><tr data-test-id="generic-table-row"></tr></tbody></table>';

describe('installCapture', () => {
  it('answers captureDiagnostics with a capture when the frame matches', () => {
    const win = makeWin(ZD_URL, ROWS);
    const c = makeChrome();
    installCapture(win as never, c.api as never);
    const res = c.send({ type: 'captureDiagnostics' });
    expect(res).toHaveBeenCalledTimes(1);
    const capture = res.mock.calls[0][0].capture;
    expect(capture.scraper).toBe('zendesk');
  });

  it('stays silent when no selector matches in this frame', () => {
    const win = makeWin(ZD_URL, '<p>none</p>');
    const c = makeChrome();
    installCapture(win as never, c.api as never);
    expect(c.send({ type: 'captureDiagnostics' })).not.toHaveBeenCalled();
  });

  it('ignores other messages and unsupported URLs', () => {
    const win = makeWin('https://example.com/', ROWS);
    const c = makeChrome();
    installCapture(win as never, c.api as never);
    expect(c.send({ type: 'captureDiagnostics' })).not.toHaveBeenCalled();
    expect(c.send({ type: 'other' })).not.toHaveBeenCalled();
  });

  it('buffers console errors and still calls the original console', () => {
    const win = makeWin(ZD_URL, ROWS);
    const original = win.console.error;
    const c = makeChrome();
    installCapture(win as never, c.api as never);
    win.console.error('[Zendesk Scraper] Error parsing row', 3);
    expect(original).toHaveBeenCalledWith('[Zendesk Scraper] Error parsing row', 3);
    const capture = c.send({ type: 'captureDiagnostics' }).mock.calls[0][0].capture;
    expect(capture.consoleErrors).toEqual(['[Zendesk Scraper] Error parsing row 3']);
  });

  it('includes fetch/xhr request shapes from performance entries', () => {
    const win = makeWin(ZD_URL, ROWS);
    win.performance.getEntriesByType = () => [
      {
        name: 'https://socrata.zendesk.com/api/v2/views/12345678/tickets',
        initiatorType: 'fetch',
        responseStatus: 200,
      },
      { name: 'https://socrata.zendesk.com/a.png', initiatorType: 'img', responseStatus: 200 },
    ];
    const c = makeChrome();
    installCapture(win as never, c.api as never);
    const capture = c.send({ type: 'captureDiagnostics' }).mock.calls[0][0].capture;
    expect(capture.requests).toEqual([
      { path: '/api/v2/views/:n/tickets', queryKeys: [], status: 200 },
    ]);
  });

  it('writes scraper health to storage on check', async () => {
    const win = makeWin(ZD_URL, ROWS);
    const c = makeChrome();
    const { checkHealth } = installCapture(win as never, c.api as never);
    await checkHealth(new Date('2026-01-01T00:00:00.000Z'));
    const health = (c.store[SCRAPER_HEALTH_KEY] as Record<string, { lastSuccess?: string }>)
      .zendesk;
    expect(health.lastSuccess).toBe('2026-01-01T00:00:00.000Z');
  });

  it('does not write health from a non-top frame with zero matches', async () => {
    const win = makeWin(ZD_URL, '<p>none</p>');
    win.top = {};
    const c = makeChrome();
    const { checkHealth } = installCapture(win as never, c.api as never);
    await checkHealth();
    expect(c.api.storage.local.set).not.toHaveBeenCalled();
  });
});
