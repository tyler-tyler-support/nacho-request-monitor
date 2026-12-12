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

  it.each(['not json', '[1,2]', 'null', '"text"'])('rejects %s', (text) => {
    expect(() => parseLogsImport(text)).toThrow();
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

// #66: the original extension (../nacho-request) exports a plain array of rows for one hostname:
// { url, method, status, ts, requestId, domain, duration, sessionCookie } plus third-party rows with
// requestId null and isThirdParty true.
describe('parseLogsImport with an export from the original extension (#66)', () => {
  const legacy = (over: Record<string, unknown> = {}) => ({
    url: 'https://data.example.gov/api/views/abcd-1234/rows.csv',
    method: 'GET',
    status: 404,
    ts: 1_760_000_000_000,
    requestId: 'legacy-req-1',
    domain: 'data.example.gov',
    duration: 321,
    sessionCookie: 'SESSION',
    ...over,
  });

  it('imports the array under logs:<domain> and derives the fields the old format lacked', () => {
    const parsed = parseLogsImport(JSON.stringify([legacy()]));
    expect(Object.keys(parsed)).toEqual(['logs:data.example.gov']);
    expect(parsed['logs:data.example.gov'][0]).toEqual({
      url: 'https://data.example.gov/api/views/abcd-1234/rows.csv',
      method: 'GET',
      status: 404,
      ts: 1_760_000_000_000,
      requestId: 'legacy-req-1',
      domain: 'data.example.gov',
      duration: 321,
      sessionCookie: 'SESSION',
      csrfToken: null,
      apiVersion: 'v2.0',
      resourceType: 'data',
      operation: 'read',
      format: 'csv',
      errorCategory: 'client',
    });
  });

  it('groups rows by hostname, falling back to the URL host when a row has no domain', () => {
    const parsed = parseLogsImport(
      JSON.stringify([legacy(), legacy({ domain: 'b.example.gov', requestId: 'r2' }), legacy({ domain: undefined, url: 'https://c.example.gov/resource/abcd-1234.json', requestId: 'r3' })])
    );
    expect(Object.keys(parsed).sort()).toEqual(['logs:b.example.gov', 'logs:c.example.gov', 'logs:data.example.gov']);
  });

  it('skips third-party rows and rows without a request id', () => {
    const parsed = parseLogsImport(
      JSON.stringify([legacy({ requestId: 'keep' }), legacy({ requestId: null, isThirdParty: true }), legacy({ requestId: '' }), legacy({ requestId: 'also-third', isThirdParty: true })])
    );
    expect(parsed['logs:data.example.gov'].map((r) => r.requestId)).toEqual(['keep']);
  });

  it('skips rows that are not usable (no URL, bad timestamp or status) without failing the file', () => {
    const parsed = parseLogsImport(JSON.stringify([legacy({ requestId: 'ok' }), legacy({ url: undefined }), legacy({ ts: 'yesterday' }), legacy({ status: null }), 'junk', null]));
    expect(parsed['logs:data.example.gov'].map((r) => r.requestId)).toEqual(['ok']);
  });

  it('keeps a missing duration as null', () => {
    const parsed = parseLogsImport(JSON.stringify([legacy({ duration: undefined })]));
    expect(parsed['logs:data.example.gov'][0].duration).toBeNull();
  });

  it('keeps the array order (the original stores newest first, like this app)', () => {
    const parsed = parseLogsImport(JSON.stringify([legacy({ requestId: 'newer', ts: 2 }), legacy({ requestId: 'older', ts: 1 })]));
    expect(parsed['logs:data.example.gov'].map((r) => r.requestId)).toEqual(['newer', 'older']);
  });

  it.each([['[]'], ['[{"third":"party"}]'], ['{"theme":"dark"}']])('rejects %s because nothing is importable', (text) => {
    expect(() => parseLogsImport(text)).toThrow(/no request logs/i);
  });
});
