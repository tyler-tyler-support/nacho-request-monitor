/** @jest-environment jsdom */
import {
  CAPTURE_VERSION,
  SCRAPER_PROBES,
  buildCapture,
  buildDiagnosticsExport,
  diagnosticsFilename,
  detectScraper,
  probeSelectors,
  requestShape,
  sanitizeConsoleMessage,
} from './captureFormat';

const doc = (markup: string): Document => {
  const d = document.implementation.createHTMLDocument('t');
  d.body.innerHTML = markup;
  return d;
};

const ZD_TABLE = `
  <table><tbody data-test-id="generic-table-body">
    <tr data-test-id="generic-table-row">
      <td data-test-id="generic-table-cells-id">#1234567</td>
      <td data-test-id="ticket-table-cells-subject"><a>Jane's login broken</a></td>
    </tr>
  </tbody></table>`;

describe('detectScraper', () => {
  it('maps URLs to a scraper id', () => {
    expect(detectScraper('https://socrata.zendesk.com/agent/filters/123')).toBe('zendesk');
    expect(detectScraper('https://tylertech.crm.dynamics.com/main.aspx?x=1')).toBe('dynamics');
    expect(detectScraper('https://support.socrata.com/hc/en-us')).toBe('kb');
    expect(detectScraper('https://example.com/')).toBeNull();
  });
});

describe('probeSelectors', () => {
  it('counts matches per selector', () => {
    const res = probeSelectors(doc(ZD_TABLE), [
      'tbody[data-test-id="generic-table-body"]',
      'tr[data-test-id="generic-table-row"]',
      '.nope',
    ]);
    expect(res.map((r) => r.matches)).toEqual([1, 1, 0]);
  });

  it('marks invalid selectors instead of throwing', () => {
    const [r] = probeSelectors(doc(''), ['<<bad']);
    expect(r).toEqual({ selector: '<<bad', matches: 0, invalid: true });
  });
});

describe('requestShape', () => {
  it('drops origin, query values, hash, and collapses id-like segments', () => {
    expect(
      requestShape(
        'https://tylertech.crm.dynamics.com/api/data/v9.2/incidents(3f2504e0-4f89-41d3-9a0c-0305e82c3301)?$select=title&$top=5#x',
        200
      )
    ).toEqual({
      path: '/api/data/v9.2/incidents(:guid)',
      queryKeys: ['$select', '$top'],
      status: 200,
    });
  });

  it('collapses numeric segments', () => {
    expect(requestShape('https://x.test/api/v2/tickets/9876543.json', 404).path).toBe(
      '/api/v2/tickets/:n.json'
    );
  });

  it('survives unparseable URLs', () => {
    expect(requestShape('not a url', 0)).toEqual({
      path: '',
      queryKeys: [],
      status: 0,
    });
  });
});

describe('sanitizeConsoleMessage', () => {
  it('scrubs ids and emails and caps length', () => {
    const msg = sanitizeConsoleMessage(
      `[Zendesk Scraper] Error for jane@acme.com case 123456789 ${'x'.repeat(500)}`
    );
    expect(msg).not.toMatch(/jane|acme|123456789/);
    expect(msg.length).toBeLessThanOrEqual(200);
    expect(msg.startsWith('[Zendesk Scraper]')).toBe(true);
  });
});

describe('buildCapture', () => {
  const base = {
    scraper: 'zendesk' as const,
    url: 'https://socrata.zendesk.com/agent/filters/123?secret=1',
    now: new Date('2026-01-02T03:04:05.000Z'),
  };

  it('produces a versioned capture with selector counts and a skeleton of the roots', () => {
    const c = buildCapture({ ...base, doc: doc(ZD_TABLE) });
    expect(c.version).toBe(CAPTURE_VERSION);
    expect(c.generatedAt).toBe('2026-01-02T03:04:05.000Z');
    expect(c.scraper).toBe('zendesk');
    expect(c.host).toBe('socrata.zendesk.com');
    const rowProbe = c.selectors.find((s) => s.selector === 'tr[data-test-id="generic-table-row"]');
    expect(rowProbe?.matches).toBe(1);
    expect(c.skeletons).toHaveLength(1);
    expect(c.skeletons[0].selector).toBe(SCRAPER_PROBES.zendesk.roots[0]);
  });

  it('contains no page text, query string, or ids', () => {
    const out = JSON.stringify(buildCapture({ ...base, doc: doc(ZD_TABLE) }));
    expect(out).not.toMatch(/Jane|login broken|1234567|secret=1/);
  });

  it('records no skeleton when roots are missing but still reports zero matches', () => {
    const c = buildCapture({ ...base, doc: doc('<p>nothing</p>') });
    expect(c.skeletons).toEqual([]);
    expect(c.selectors.every((s) => s.matches === 0)).toBe(true);
  });

  it('includes sanitized console errors and request shapes', () => {
    const c = buildCapture({
      ...base,
      doc: doc(ZD_TABLE),
      errors: ['[Zendesk Scraper] Error parsing row 3: boom'],
      requests: [
        {
          url: 'https://socrata.zendesk.com/api/v2/tickets/99999999.json?x=1',
          status: 200,
        },
      ],
    });
    expect(c.consoleErrors).toEqual(['[Zendesk Scraper] Error parsing row 3: boom']);
    expect(c.requests).toEqual([
      { path: '/api/v2/tickets/:n.json', queryKeys: ['x'], status: 200 },
    ]);
  });

  it('aggregates a redaction report', () => {
    const c = buildCapture({ ...base, doc: doc(ZD_TABLE) });
    expect(c.redaction.textNodes).toBeGreaterThan(0);
    expect(c.redaction.idsRemoved).toBeGreaterThan(0);
  });

  it('shrinks the skeleton until the serialized capture fits the byte cap', () => {
    const rows = Array.from(
      { length: 400 },
      () => '<tr data-test-id="generic-table-row"><td>x</td></tr>'
    ).join('');
    const big = doc(`<table><tbody data-test-id="generic-table-body">${rows}</tbody></table>`);
    const c = buildCapture({ ...base, doc: big, maxBytes: 8000 });
    expect(JSON.stringify(c).length).toBeLessThanOrEqual(8000);
    expect(c.redaction.nodesTruncated).toBeGreaterThan(0);
  });
});

describe('buildDiagnosticsExport', () => {
  const capture = buildCapture({
    scraper: 'zendesk',
    doc: doc(ZD_TABLE),
    url: 'https://socrata.zendesk.com/agent/filters/1',
    now: new Date('2026-01-02T03:04:05.000Z'),
  });

  it('wraps the capture with a version and a separate redaction report', () => {
    const file = buildDiagnosticsExport(capture);
    expect(file.formatVersion).toBe(CAPTURE_VERSION);
    expect(file.redactionReport).toEqual(capture.redaction);
    expect('redaction' in file.capture).toBe(false);
    expect(file.capture.scraper).toBe('zendesk');
  });

  it('names the file after the scraper and capture time (UTC)', () => {
    expect(diagnosticsFilename(capture)).toBe('nacho-diagnostics-zendesk-20260102-030405.json');
  });
});
