import type { LogEntry } from '../shared/types/LogEntry';
import type { SocrataCase } from '../shared/types/socrata';
import type { ZendeskTicket } from '../shared/types/zendesk';

export const DEMO_HOST = 'demo.data.socrata.com';
export const OTHER_HOST = 'sample.data.socrata.com';

const now = Date.now();
const mk = (i: number, over: Partial<LogEntry>): LogEntry => ({
  url: `https://${DEMO_HOST}/api/views/abcd-${1000 + i}/rows.json`,
  method: 'GET',
  status: 200,
  ts: now - i * 60_000,
  requestId: `demo-request-${i}`,
  domain: DEMO_HOST,
  duration: 120 + i * 37,
  sessionCookie: null,
  csrfToken: null,
  apiVersion: 'v2.1',
  resourceType: 'view',
  operation: 'read',
  format: 'json',
  errorCategory: null,
  ...over,
});

export const demoLogs: LogEntry[] = [
  mk(0, {}),
  mk(1, { url: `https://${DEMO_HOST}/api/v3/views/abcd-2000/query.json`, method: 'POST', apiVersion: 'v3', resourceType: 'query', operation: 'query' }),
  mk(2, { status: 404, errorCategory: 'client' }),
  mk(3, { status: 500, errorCategory: 'server', duration: 2400 }),
  mk(4, { status: 429, errorCategory: 'rate-limit', duration: 90 }),
  mk(5, { url: `https://${DEMO_HOST}/api/views/abcd-3000/rows.csv`, format: 'csv', resourceType: 'export' }),
  mk(6, { status: 401, errorCategory: 'auth' }),
  mk(7, { method: 'PUT', operation: 'update', status: 202 }),
];

// Same endpoints on a second domain (faster) so the duration graph has a cross-domain baseline.
export const otherLogs: LogEntry[] = demoLogs.map((l, i) => ({
  ...l,
  url: l.url.replace(DEMO_HOST, OTHER_HOST),
  domain: OTHER_HOST,
  requestId: `sample-request-${i}`,
  status: 200,
  errorCategory: null,
  duration: l.duration === null ? null : Math.round(l.duration * 0.4),
}));

const day = 86_400_000;
const mkCase = (i: number, status: string, priority: string): SocrataCase => ({
  caseId: `demo-case-${i}`,
  caseNumber: `CAS-0${1000 + i}`,
  title: `Demo case ${i}: dataset fails to publish`,
  status,
  priority,
  assignee: i % 2 ? 'Alex Demo' : 'Sam Sample',
  customer: ['City of Demo', 'County of Sample', 'State Example'][i % 3],
  product: 'Data & Insights',
  createdDate: new Date(now - (i + 3) * day).toISOString(),
  createdTimestamp: now - (i + 3) * day,
  modifiedDate: new Date(now - i * day).toISOString(),
  modifiedTimestamp: now - i * day,
  url: '#',
  lastScraped: now,
});

export const demoSocrataCases: SocrataCase[] = [
  mkCase(1, 'Active', 'High'),
  mkCase(2, 'In Progress', 'Normal'),
  mkCase(3, 'Pending', 'Low'),
  mkCase(4, 'Resolved', 'Normal'),
  mkCase(5, 'Active', 'Normal'),
];

const mkTicket = (i: number, status: string): ZendeskTicket => ({
  ticketId: `${40000 + i}`,
  subject: `Demo ticket ${i}: export returns empty file`,
  status,
  requester: ['Pat Requester', 'Jordan Sample'][i % 2],
  organization: ['City of Demo', 'County of Sample'][i % 2],
  assignee: i % 2 ? 'Alex Demo' : 'Sam Sample',
  requested: new Date(now - i * day).toISOString(),
  requestedTimestamp: now - i * day,
  url: '#',
  lastScraped: now,
});

export const demoZendeskTickets: ZendeskTicket[] = [mkTicket(1, 'open'), mkTicket(2, 'pending'), mkTicket(3, 'solved')];

export const defaultSeed = {
  local: {
    [`logs:${DEMO_HOST}`]: demoLogs,
    [`logs:${OTHER_HOST}`]: otherLogs,
    socrataCaseList: demoSocrataCases,
    zendeskTicketList: demoZendeskTickets,
  },
  sync: {
    socrataCaseSettings: { enabled: true, refreshInterval: 15, apiEndpoint: '', lastFetch: now },
  },
};
