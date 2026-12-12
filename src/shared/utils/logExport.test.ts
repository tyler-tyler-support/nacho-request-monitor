import { buildCsvExport, buildJsonExport, exportFilename, parseLogsImport } from './logExport';
import type { LogEntry } from '../types';

const log = (over: Partial<LogEntry> = {}): LogEntry => ({
  url: 'https://demo.data.socrata.com/api/views/abcd-1234/rows.json',
  method: 'GET',
  status: 500,
  ts: Date.UTC(2026, 11, 11, 20, 0, 0),
  requestId: 'req-1',
  domain: 'demo.data.socrata.com',
  duration: 240,
  sessionCookie: 'SESSION-SECRET',
  csrfToken: 'CSRF-SECRET',
  apiVersion: 'v2.0',
  resourceType: 'data',
  operation: 'read',
  format: 'json',
  errorCategory: 'server',
  ...over,
});

describe('buildJsonExport', () => {
  it('keys logs by `logs:<hostname>`, the format Import JSON reads', () => {
    const text = buildJsonExport({ 'demo.data.socrata.com': [log()], 'b.example.gov': [log({ domain: 'b.example.gov' })] }, { includeCookies: true });
    expect(Object.keys(JSON.parse(text)).sort()).toEqual(['logs:b.example.gov', 'logs:demo.data.socrata.com']);
  });

  it('omits session and CSRF cookie values unless asked (they are sensitive)', () => {
    const without = JSON.parse(buildJsonExport({ h: [log()] }, { includeCookies: false }));
    expect(without['logs:h'][0].sessionCookie).toBeNull();
    expect(without['logs:h'][0].csrfToken).toBeNull();
    expect(JSON.stringify(without)).not.toContain('SECRET');

    const withCookies = JSON.parse(buildJsonExport({ h: [log()] }, { includeCookies: true }));
    expect(withCookies['logs:h'][0].sessionCookie).toBe('SESSION-SECRET');
  });

  it('round-trips through the import parser unchanged', () => {
    const input = { 'demo.data.socrata.com': [log(), log({ requestId: 'req-2', status: 404 })] };
    const parsed = parseLogsImport(buildJsonExport(input, { includeCookies: true }));
    expect(parsed).toEqual({ 'logs:demo.data.socrata.com': input['demo.data.socrata.com'] });
  });
});

describe('parseLogsImport', () => {
  it('keeps only `logs:` keys whose value is an array', () => {
    const parsed = parseLogsImport(JSON.stringify({ 'logs:a': [log()], 'logs:b': 'nope', other: [log()], theme: 'dark' }));
    expect(Object.keys(parsed)).toEqual(['logs:a']);
  });

  it.each(['not json', 'null', '"text"'])('rejects %s', (text) => {
    expect(() => parseLogsImport(text)).toThrow();
  });

  it('throws when the file holds nothing importable', () => {
    expect(() => parseLogsImport(JSON.stringify({ theme: 'dark' }))).toThrow(/nothing importable/i);
    expect(() => parseLogsImport('[]')).toThrow(/nothing importable/i);
  });
});

// Rows written by the original extension (`popup/popup.js`): fewer fields, third-party rows included.
const legacyRow = (over: Record<string, unknown> = {}) => ({
  url: 'https://demo.data.socrata.com/api/views/abcd-1234/rows.json',
  method: 'GET',
  status: 500,
  ts: Date.UTC(2026, 11, 11, 20, 0, 0),
  requestId: 'req-legacy-1',
  domain: 'demo.data.socrata.com',
  duration: 240,
  sessionCookie: 'SESSION-SECRET',
  ...over,
});

describe('parseLogsImport of an original-extension export', () => {
  it('accepts the legacy array and groups rows under `logs:<domain>`', () => {
    const parsed = parseLogsImport(
      JSON.stringify([
        legacyRow(),
        legacyRow({ requestId: 'req-legacy-2', domain: 'other.example.gov', url: 'https://other.example.gov/api/v3/views/x/query.json', method: 'POST', status: 200 }),
      ])
    );

    expect(Object.keys(parsed).sort()).toEqual(['logs:demo.data.socrata.com', 'logs:other.example.gov']);
    expect(parsed['logs:demo.data.socrata.com']).toHaveLength(1);
  });

  it('derives the missing classification fields from url, method and status', () => {
    const [row] = parseLogsImport(JSON.stringify([legacyRow()]))['logs:demo.data.socrata.com'];

    expect(row).toEqual({
      url: 'https://demo.data.socrata.com/api/views/abcd-1234/rows.json',
      method: 'GET',
      status: 500,
      ts: Date.UTC(2026, 11, 11, 20, 0, 0),
      requestId: 'req-legacy-1',
      domain: 'demo.data.socrata.com',
      duration: 240,
      sessionCookie: 'SESSION-SECRET',
      csrfToken: null,
      apiVersion: 'v2.0',
      resourceType: 'data',
      operation: 'read',
      format: 'json',
      errorCategory: 'server',
    });
  });

  it('falls back to the URL hostname when the row has no domain', () => {
    const parsed = parseLogsImport(JSON.stringify([legacyRow({ domain: undefined })]));
    expect(Object.keys(parsed)).toEqual(['logs:demo.data.socrata.com']);
  });

  it('skips third-party rows, rows without a request id and invalid rows', () => {
    const parsed = parseLogsImport(
      JSON.stringify([
        legacyRow(),
        legacyRow({ requestId: 'third', isThirdParty: true }),
        legacyRow({ requestId: null }),
        legacyRow({ requestId: 'no-url', url: undefined }),
        legacyRow({ requestId: 'bad-method', method: 'OPTIONS' }),
        legacyRow({ requestId: 'bad-ts', ts: 'yesterday' }),
        'not a row',
        null,
      ])
    );

    expect(parsed['logs:demo.data.socrata.com'].map((r) => r.requestId)).toEqual(['req-legacy-1']);
  });

  it('throws when every row is third-party or invalid', () => {
    expect(() => parseLogsImport(JSON.stringify([legacyRow({ isThirdParty: true }), legacyRow({ requestId: null })]))).toThrow(
      /nothing importable/i
    );
  });
});

describe('buildCsvExport', () => {
  const lines = (csv: string) => csv.trimEnd().split('\r\n');

  it('writes a header and one row per request, with an ISO timestamp', () => {
    const rows = lines(buildCsvExport([log()], { includeCookies: false }));
    expect(rows[0]).toBe('time,method,status,url,requestId,domain,durationMs,apiVersion,resourceType,operation,format,errorCategory');
    expect(rows[1]).toBe(
      '2026-12-11T20:00:00.000Z,GET,500,https://demo.data.socrata.com/api/views/abcd-1234/rows.json,req-1,demo.data.socrata.com,240,v2.0,data,read,json,server'
    );
  });

  it('adds cookie columns only when requested', () => {
    expect(buildCsvExport([log()], { includeCookies: false })).not.toMatch(/SECRET|sessionCookie/);
    const csv = buildCsvExport([log()], { includeCookies: true });
    expect(lines(csv)[0]).toMatch(/,sessionCookie,csrfToken$/);
    expect(lines(csv)[1]).toMatch(/,SESSION-SECRET,CSRF-SECRET$/);
  });

  it('quotes commas, quotes and newlines (RFC 4180)', () => {
    const csv = buildCsvExport([log({ url: 'https://x/a,b?q="1"\nz' })], { includeCookies: false });
    expect(csv).toContain('"https://x/a,b?q=""1""\nz"');
  });

  it('neutralizes spreadsheet formulas in text cells', () => {
    const csv = buildCsvExport([log({ requestId: '=HYPERLINK("http://evil")', url: '+cmd|calc' })], { includeCookies: false });
    expect(csv).toContain(`"'=HYPERLINK(""http://evil"")"`);
    expect(csv).toContain(",'+cmd|calc,");
  });

  it('leaves empty cells for missing values and handles no rows', () => {
    const row = lines(buildCsvExport([log({ duration: null, format: null, errorCategory: null })], { includeCookies: false }))[1];
    expect(row.endsWith(',v2.0,data,read,,')).toBe(true);
    expect(lines(buildCsvExport([], { includeCookies: false }))).toHaveLength(1);
  });
});

describe('exportFilename', () => {
  it('names the file by scope and local-independent UTC timestamp', () => {
    const now = new Date(Date.UTC(2026, 11, 11, 20, 5, 9));
    expect(exportFilename('json', 'demo.data.socrata.com', now)).toBe('nacho-logs-demo.data.socrata.com-20261211-200509.json');
    expect(exportFilename('csv', 'all-hosts', now)).toBe('nacho-logs-all-hosts-20261211-200509.csv');
  });
});
