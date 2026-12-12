import type { LogEntry } from '../types';
import { parseSocrataRequest } from './socrataRequest';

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

/** A row from the original extension's export: fewer fields, and third-party requests mixed in. */
interface LegacyRow {
  url?: unknown;
  method?: unknown;
  status?: unknown;
  ts?: unknown;
  requestId?: unknown;
  domain?: unknown;
  duration?: unknown;
  sessionCookie?: unknown;
  isThirdParty?: unknown;
}

const hostOf = (url: string): string | null => {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
};

/** Converts one original-extension row to a LogEntry, or null when it isn't a usable Socrata request. */
function fromLegacyRow(raw: unknown): LogEntry | null {
  if (raw === null || typeof raw !== 'object') return null;
  const row = raw as LegacyRow;
  if (row.isThirdParty || typeof row.requestId !== 'string' || row.requestId === '') return null;
  if (typeof row.url !== 'string' || typeof row.ts !== 'number' || typeof row.status !== 'number') return null;
  const domain = typeof row.domain === 'string' && row.domain ? row.domain : hostOf(row.url);
  if (!domain) return null;
  const method = (typeof row.method === 'string' ? row.method : 'GET').toUpperCase();
  return {
    url: row.url,
    method: method as LogEntry['method'],
    status: row.status,
    ts: row.ts,
    requestId: row.requestId,
    domain,
    duration: typeof row.duration === 'number' ? row.duration : null,
    sessionCookie: typeof row.sessionCookie === 'string' ? row.sessionCookie : null,
    csrfToken: null,
    ...parseSocrataRequest(row.url, method, row.status),
  };
}

/**
 * Parses an Import JSON file. Two formats are accepted:
 *  - this app's export: `{ "logs:<hostname>": LogEntry[] }` (only `logs:` keys holding arrays are kept)
 *  - the original extension's export: a plain array of rows, grouped here by hostname
 * Throws when the file isn't JSON of either shape or contains no request logs.
 */
export function parseLogsImport(text: string): Record<string, LogEntry[]> {
  const data: unknown = JSON.parse(text);
  const result: Record<string, LogEntry[]> = {};

  if (Array.isArray(data)) {
    for (const raw of data) {
      const entry = fromLegacyRow(raw);
      if (entry) (result[`logs:${entry.domain}`] ||= []).push(entry);
    }
  } else if (data !== null && typeof data === 'object') {
    for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
      if (key.startsWith('logs:') && Array.isArray(value)) result[key] = value as LogEntry[];
    }
  } else {
    throw new Error('Expected a JSON object with "logs:<hostname>" keys, or an array of log rows');
  }

  if (Object.keys(result).length === 0) throw new Error('No request logs found in this file');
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
