/**
 * Diagnostics capture: what a content script sees on a live page, reduced to
 * structure only. Pure functions over a Document so they are unit-testable and
 * can be bundled into the capture content script unchanged.
 */
import {
  RedactionReport,
  SkeletonNode,
  emptyRedactionReport,
  sanitizeElement,
  maskText,
  DEFAULT_MAX_NODES,
} from './captureSanitizer';

export const CAPTURE_VERSION = 1;
export const DEFAULT_MAX_BYTES = 200_000;
const MAX_MESSAGE_LENGTH = 200;

export type ScraperId = 'dynamics' | 'zendesk' | 'kb';

export interface ScraperProbe {
  label: string;
  urlPattern: RegExp;
  /** Containers whose structure is captured (first match of each). */
  roots: string[];
  /** Any one of these matching counts as a healthy scrape (see scraperHealth). */
  primary: string[];
  /**
   * False when the scraper legitimately finds nothing on normal pages (KB sign-in links exist
   * only when signed out), so absence must not be recorded as a failure.
   */
  reportsFailures: boolean;
  /** Selectors the content script depends on; match counts are reported. */
  selectors: string[];
}

export const SCRAPER_PROBES: Record<ScraperId, ScraperProbe> = {
  zendesk: {
    label: 'Zendesk ticket scraper',
    urlPattern: /^https:\/\/socrata\.zendesk\.com\/agent\/filters\//,
    roots: ['tbody[data-test-id="generic-table-body"]'],
    primary: ['tr[data-test-id="generic-table-row"]'],
    reportsFailures: true,
    selectors: [
      'tbody[data-test-id="generic-table-body"]',
      'tr[data-test-id="generic-table-row"]',
      'td[data-test-id="generic-table-cells-id"]',
      'td[data-test-id="ticket-table-cells-subject"] a',
      'td[data-test-id="ticket-table-cells-status"] span[aria-label]',
      'td[data-test-id="generic-table-cells-date"] time',
      'td[data-test-id="ticket-table-cells-assignee"]',
      'td[aria-label]',
    ],
  },
  dynamics: {
    label: 'Dynamics CRM helper',
    urlPattern: /^https:\/\/tylertech\.crm\.dynamics\.com\//,
    roots: ['.ag-root-wrapper', 'section[data-id]', 'div[id*="timeline_record_content"]'],
    primary: ['.ag-row:not(.ag-header-row)', 'section[data-id]'],
    reportsFailures: true,
    selectors: [
      '.ag-root-wrapper',
      '.ag-row:not(.ag-header-row)',
      '.ag-cell',
      'section[data-id]',
      'h1',
      'h2[data-id^="header"]',
      'button.ms-Link',
      'h3[aria-label="Timeline"]',
      'a#TL_LoadMoreRecordsnotescontrol',
      'button[aria-label="View more"]',
      'button[data-id="notescontrol-action_bar_add_command"]',
      'div[id*="timeline_record_content"][id*="timeline_field_description"]',
    ],
  },
  kb: {
    label: 'KB auto sign-in',
    urlPattern:
      /^https:\/\/(support\.socrata\.com\/hc\/|socrata\.zendesk\.com\/auth\/v2\/login\/signin)/,
    roots: ['form'],
    primary: ['a.login[data-auth-action="signin"]', 'a.switch_link.role.agent'],
    reportsFailures: false,
    selectors: ['a.login[data-auth-action="signin"]', 'a.switch_link.role.agent'],
  },
};

export function detectScraper(url: string): ScraperId | null {
  for (const id of Object.keys(SCRAPER_PROBES) as ScraperId[]) {
    if (SCRAPER_PROBES[id].urlPattern.test(url)) return id;
  }
  return null;
}

export interface SelectorProbeResult {
  selector: string;
  matches: number;
  invalid?: boolean;
}

export function probeSelectors(root: ParentNode, selectors: string[]): SelectorProbeResult[] {
  return selectors.map((selector) => {
    try {
      return { selector, matches: root.querySelectorAll(selector).length };
    } catch {
      return { selector, matches: 0, invalid: true };
    }
  });
}

export interface RequestShape {
  path: string;
  queryKeys: string[];
  status: number;
}

/** Path words that are API vocabulary, not customer data. Anything else becomes `:x`. */
const ALLOWED_PATH_WORDS = new Set([
  'api',
  'data',
  'odata',
  'agent',
  'filters',
  'lotus',
  'sessions',
  'requests',
  'events',
  'search',
  'count',
  'export',
  'incremental',
  'resource',
  'resources',
  'tickets',
  'ticket',
  'views',
  'users',
  'organizations',
  'comments',
  'audits',
  'incidents',
  'annotations',
  'activitypointers',
  'systemusers',
  'accounts',
  'contacts',
  'cases',
  'metadata',
  'batch',
]);

function maskSegment(segment: string): string {
  if (segment === '') return segment;
  if (/^v\d+(\.\d+)?$/i.test(segment)) return segment;
  const m = /^([A-Za-z_]+)(\([^)]*\))?(\.json)?$/.exec(segment);
  if (m && ALLOWED_PATH_WORDS.has(m[1].toLowerCase())) {
    return m[1] + (m[2] ? '(:id)' : '') + (m[3] ?? '');
  }
  return ':x';
}

export function requestShape(url: string, status: number): RequestShape {
  try {
    const u = new URL(url);
    return {
      path: u.pathname.split('/').map(maskSegment).join('/'),
      queryKeys: Array.from(new Set(u.searchParams.keys())),
      status,
    };
  } catch {
    return { path: '', queryKeys: [], status };
  }
}

/** Words from the scrapers' own message templates; everything else in a message is masked. */
const ALLOWED_MESSAGE_WORDS = new Set([
  'error',
  'parsing',
  'row',
  'rows',
  'saving',
  'ticket',
  'tickets',
  'case',
  'cases',
  'not',
  'found',
  'failed',
  'to',
  'reading',
  'null',
  'undefined',
  'of',
  'properties',
  'cannot',
  'read',
  'no',
  'table',
  'with',
  'for',
  'the',
  'in',
  'warning',
]);

function maskMessageToken(token: string): string {
  const core = token.replace(/[:,.;]+$/, '');
  const tail = token.slice(core.length);
  const keep =
    ALLOWED_MESSAGE_WORDS.has(core.toLowerCase()) ||
    /^[A-Za-z]*Error$/.test(core) ||
    /^\d{1,4}$/.test(core);
  return (keep ? core : maskText(core)) + tail;
}

/** Keep the `[Tag]` prefix and known words; mask every other word (default-deny). */
export function sanitizeConsoleMessage(message: string): string {
  const prefix = /^\[[A-Za-z ]{1,40}\]/.exec(message)?.[0] ?? '';
  const rest = message
    .slice(prefix.length)
    .split(/(\s+)/)
    .map((tok) => (tok === '' || /^\s+$/.test(tok) ? tok : maskMessageToken(tok)))
    .join('');
  return (prefix + rest).slice(0, MAX_MESSAGE_LENGTH);
}

export interface DiagnosticsCapture {
  version: number;
  generatedAt: string;
  scraper: ScraperId;
  host: string;
  selectors: SelectorProbeResult[];
  skeletons: { selector: string; skeleton: SkeletonNode }[];
  consoleErrors: string[];
  requests: RequestShape[];
  redaction: RedactionReport;
}

export interface BuildCaptureInput {
  scraper: ScraperId;
  doc: Document;
  url: string;
  now?: Date;
  errors?: string[];
  requests?: { url: string; status: number }[];
  maxBytes?: number;
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

function skeletonsFor(doc: Document, roots: string[], maxNodes: number) {
  const report = emptyRedactionReport();
  const skeletons: DiagnosticsCapture['skeletons'] = [];
  for (const selector of roots) {
    const el = doc.querySelector(selector);
    if (!el) continue;
    const res = sanitizeElement(el, { maxNodes });
    skeletons.push({ selector, skeleton: res.skeleton });
    (Object.keys(report) as (keyof RedactionReport)[]).forEach((k) => {
      report[k] += res.report[k];
    });
  }
  return { skeletons, report };
}

export function buildCapture(input: BuildCaptureInput): DiagnosticsCapture {
  const probe = SCRAPER_PROBES[input.scraper];
  const maxBytes = input.maxBytes ?? DEFAULT_MAX_BYTES;
  const base = {
    version: CAPTURE_VERSION,
    generatedAt: (input.now ?? new Date()).toISOString(),
    scraper: input.scraper,
    host: hostOf(input.url),
    selectors: probeSelectors(input.doc, probe.selectors),
    consoleErrors: (input.errors ?? []).map(sanitizeConsoleMessage),
    requests: (input.requests ?? []).map((r) => requestShape(r.url, r.status)),
  };

  let maxNodes = DEFAULT_MAX_NODES;
  for (;;) {
    const { skeletons, report } = skeletonsFor(input.doc, probe.roots, maxNodes);
    const capture: DiagnosticsCapture = {
      ...base,
      skeletons,
      redaction: report,
    };
    if (JSON.stringify(capture).length <= maxBytes || maxNodes <= 4) return capture;
    maxNodes = Math.floor(maxNodes / 2);
  }
}

export interface DiagnosticsExport {
  formatVersion: number;
  capture: Omit<DiagnosticsCapture, 'redaction'>;
  redactionReport: RedactionReport;
}

/** The shareable file: the capture plus a separate report of what was removed. */
export function buildDiagnosticsExport(capture: DiagnosticsCapture): DiagnosticsExport {
  const { redaction, ...rest } = capture;
  return { formatVersion: CAPTURE_VERSION, capture: rest, redactionReport: redaction };
}

export function diagnosticsFilename(capture: DiagnosticsCapture): string {
  const stamp = capture.generatedAt
    .replace(/\.\d+Z$/, '')
    .replace(/[-:]/g, '')
    .replace('T', '-');
  return `nacho-diagnostics-${capture.scraper}-${stamp}.json`;
}
