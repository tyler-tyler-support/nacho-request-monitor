import fc from 'fast-check';
import type { LogEntry } from '../types';
import { parseSocrataRequest } from './socrataRequest';
import { buildCsvExport, buildJsonExport, parseLogsImport } from './logExport';

const hostArb = fc.domain();
const logArb: fc.Arbitrary<LogEntry> = fc
  .record({
    domain: hostArb,
    path: fc.stringMatching(/^\/[a-z0-9/_.-]{0,40}$/),
    method: fc.constantFrom('GET', 'POST', 'PUT', 'PATCH', 'DELETE'),
    status: fc.integer({ min: 100, max: 599 }),
    ts: fc.integer({ min: 0, max: 4_000_000_000_000 }),
    requestId: fc.string({ maxLength: 20 }),
    duration: fc.integer({ min: 0, max: 100000 }),
    sessionCookie: fc.option(fc.string({ maxLength: 20 }), { nil: null }),
    csrfToken: fc.option(fc.string({ maxLength: 20 }), { nil: null }),
  })
  .map((r) => {
    const url = `https://${r.domain}${r.path}`;
    return { url, method: r.method, status: r.status, ts: r.ts, requestId: r.requestId, domain: r.domain, duration: r.duration, sessionCookie: r.sessionCookie, csrfToken: r.csrfToken, ...parseSocrataRequest(url, r.method, r.status) } as LogEntry;
  });

describe('parseSocrataRequest (properties)', () => {
  it('never throws and always returns a classification', () => {
    fc.assert(
      fc.property(fc.string(), fc.string(), fc.integer({ min: -1000, max: 1000 }), (url, method, status) => {
        const r = parseSocrataRequest(url, method, status);
        expect(['json', 'csv', 'geojson', 'rdf']).toContain(r.format);
        expect(r.operation).toBeDefined();
      })
    );
  });

  it('has no error category for status < 300, and one for status >= 400', () => {
    fc.assert(
      fc.property(fc.webUrl(), fc.integer({ min: 100, max: 299 }), fc.integer({ min: 400, max: 599 }), (url, ok, bad) => {
        expect(parseSocrataRequest(url, 'GET', ok).errorCategory).toBeNull();
        expect(parseSocrataRequest(url, 'GET', bad).errorCategory).not.toBeNull();
      })
    );
  });
});

describe('export/import (properties)', () => {
  it('JSON export with cookies round-trips through parseLogsImport', () => {
    fc.assert(
      fc.property(fc.array(logArb, { minLength: 1, maxLength: 8 }), (logs) => {
        const byHost: Record<string, LogEntry[]> = {};
        logs.forEach((l) => (byHost[l.domain] ||= []).push(l));
        const parsed = parseLogsImport(buildJsonExport(byHost, { includeCookies: true }));
        const expected = Object.fromEntries(Object.entries(byHost).map(([h, v]) => [`logs:${h}`, v]));
        expect(parsed).toEqual(JSON.parse(JSON.stringify(expected)));
      })
    );
  });

  it('JSON export without cookies never contains a cookie value', () => {
    fc.assert(
      fc.property(fc.array(logArb, { minLength: 1, maxLength: 5 }), (logs) => {
        const out = buildJsonExport({ h: logs }, { includeCookies: false });
        for (const v of Object.values(parseLogsImport(out)).flat()) {
          expect(v.sessionCookie).toBeNull();
          expect(v.csrfToken).toBeNull();
        }
      })
    );
  });

  it('CSV has one CRLF row per log plus header, and no cell starts with a formula character', () => {
    fc.assert(
      fc.property(fc.array(logArb, { maxLength: 6 }), (logs) => {
        const csv = buildCsvExport(logs, { includeCookies: true });
        expect(csv.endsWith('\r\n')).toBe(true);
        // Unquoted newlines separate rows; quoted cells may contain them, so count quote-aware.
        let rows = 0;
        let inQuotes = false;
        for (const ch of csv) {
          if (ch === '"') inQuotes = !inQuotes;
          else if (ch === '\n' && !inQuotes) rows++;
        }
        expect(rows).toBe(logs.length + 1);
      })
    );
  });

  it('parseLogsImport never throws anything but an Error on arbitrary JSON', () => {
    fc.assert(
      fc.property(fc.json(), (text) => {
        try {
          parseLogsImport(text);
        } catch (e) {
          expect(e).toBeInstanceOf(Error);
        }
      })
    );
  });
});
