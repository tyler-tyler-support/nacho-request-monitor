import type { LogEntry } from '../types';

export interface ExportOptions {
  /** Session and CSRF cookie values are sensitive: left out unless explicitly requested. */
  includeCookies: boolean;
}

const stripCookies = (log: LogEntry): LogEntry => ({ ...log, sessionCookie: null, csrfToken: null });

/** JSON in exactly the shape Import JSON reads: `{ "logs:<hostname>": LogEntry[] }`. */
export function buildJsonExport(logsByHost: Record<string, LogEntry[]>, { includeCookies }: ExportOptions): string {
  const out: Record<string, LogEntry[]> = {};
  for (const host of Object.keys(logsByHost).sort()) {
    out[`logs:${host}`] = includeCookies ? logsByHost[host] : logsByHost[host].map(stripCookies);
  }
  return JSON.stringify(out, null, 2);
}

/** Parses an Import JSON file: only `logs:<hostname>` keys holding arrays are kept. Throws on anything else. */
export function parseLogsImport(text: string): Record<string, LogEntry[]> {
  const data: unknown = JSON.parse(text);
  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Expected a JSON object with "logs:<hostname>" keys');
  }
  const result: Record<string, LogEntry[]> = {};
  for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
    if (key.startsWith('logs:') && Array.isArray(value)) result[key] = value as LogEntry[];
  }
  return result;
}

const CSV_COLUMNS: { header: string; value: (l: LogEntry) => string | number | null }[] = [
  { header: 'time', value: (l) => new Date(l.ts).toISOString() },
  { header: 'method', value: (l) => l.method },
  { header: 'status', value: (l) => l.status },
  { header: 'url', value: (l) => l.url },
  { header: 'requestId', value: (l) => l.requestId },
  { header: 'domain', value: (l) => l.domain },
  { header: 'durationMs', value: (l) => l.duration },
  { header: 'apiVersion', value: (l) => l.apiVersion },
  { header: 'resourceType', value: (l) => l.resourceType },
  { header: 'operation', value: (l) => l.operation },
  { header: 'format', value: (l) => l.format },
  { header: 'errorCategory', value: (l) => l.errorCategory },
];
const COOKIE_COLUMNS: typeof CSV_COLUMNS = [
  { header: 'sessionCookie', value: (l) => l.sessionCookie },
  { header: 'csrfToken', value: (l) => l.csrfToken },
];

function csvCell(value: string | number | null): string {
  if (value === null || value === undefined) return '';
  let text = String(value);
  // Spreadsheet formula injection: text starting with = + - @ (or tab/CR) would be evaluated when opened.
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** CSV (RFC 4180, CRLF rows) of the given requests. */
export function buildCsvExport(logs: LogEntry[], { includeCookies }: ExportOptions): string {
  const columns = includeCookies ? [...CSV_COLUMNS, ...COOKIE_COLUMNS] : CSV_COLUMNS;
  const rows = [columns.map((c) => c.header).join(',')];
  for (const log of logs) rows.push(columns.map((c) => csvCell(c.value(log))).join(','));
  return `${rows.join('\r\n')}\r\n`;
}

/** e.g. nacho-logs-demo.data.socrata.com-20261211-200509.json (UTC timestamp). */
export function exportFilename(kind: 'json' | 'csv', scope: string, now: Date): string {
  const stamp = now.toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
  return `nacho-logs-${scope}-${stamp}.${kind}`;
}
