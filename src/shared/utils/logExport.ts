import type { LogEntry } from '../types';
import { getDomainFromUrl } from './domain';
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

const METHODS = new Set(['GET', 'POST', 'PUT', 'DELETE', 'PATCH']);

/**
 * One row of an export written by the original extension (`popup/popup.js`): a plain array of rows with fewer
 * fields than LogEntry, including third-party requests. Anything that cannot be turned into a LogEntry is skipped.
 */
function fromLegacyRow(row: unknown): { domain: string; entry: LogEntry } | null {
  if (row === null || typeof row !== 'object' || Array.isArray(row)) return null;
  const r = row as Record<string, unknown>;
  if (r.isThirdParty === true) return null; // third-party rows are not Socrata requests
  if (r.requestId === null || r.requestId === undefined || r.requestId === '') return null;
  if (typeof r.url !== 'string' || r.url === '') return null;
  const method = typeof r.method === 'string' ? r.method.toUpperCase() : '';
  if (!METHODS.has(method)) return null;
  if (typeof r.status !== 'number' || !Number.isFinite(r.status)) return null;
  if (typeof r.ts !== 'number' || !Number.isFinite(r.ts)) return null;
  const host = typeof r.domain === 'string' && r.domain !== '' ? r.domain : getDomainFromUrl(r.url);
  if (host === '') return null;

  const parsed = parseSocrataRequest(r.url, method, r.status);
  return {
    domain: host,
    entry: {
      url: r.url,
      method: method as LogEntry['method'],
      status: r.status,
      ts: r.ts,
      requestId: String(r.requestId),
      domain: host,
      duration: typeof r.duration === 'number' ? r.duration : null,
      sessionCookie: typeof r.sessionCookie === 'string' ? r.sessionCookie : null,
      csrfToken: null, // the original extension never stored one
      apiVersion: parsed.apiVersion,
      resourceType: parsed.resourceType,
      operation: parsed.operation,
      format: parsed.format,
      errorCategory: parsed.errorCategory,
    },
  };
}

/**
 * Parses an Import JSON file. Two shapes are accepted:
 * - this app's export, `{ "logs:<hostname>": LogEntry[] }`;
 * - the original extension's export, a plain array of rows, grouped here by `domain` (or the URL hostname).
 * Throws when the file is neither, or when it holds nothing importable, so the caller never reports a 0 import.
 */
export function parseLogsImport(text: string): Record<string, LogEntry[]> {
  const data: unknown = JSON.parse(text);
  const result: Record<string, LogEntry[]> = {};

  if (Array.isArray(data)) {
    for (const row of data) {
      const parsed = fromLegacyRow(row);
      if (!parsed) continue;
      const key = `logs:${parsed.domain}`;
      (result[key] ??= []).push(parsed.entry);
    }
  } else {
    if (data === null || typeof data !== 'object') {
      throw new Error('Expected an array of log rows or a JSON object with "logs:<hostname>" keys');
    }
    for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
      if (key.startsWith('logs:') && Array.isArray(value)) result[key] = value as LogEntry[];
    }
  }

  if (Object.keys(result).length === 0) {
    throw new Error('Nothing importable in this file: expected this app\'s export or one from the original extension');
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
