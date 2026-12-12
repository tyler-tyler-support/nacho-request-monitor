import { buildDashboardCases, isClosedStatus } from './dashboardCases';
import type { CaseData } from '../types/cases';
import type { SocrataCase } from '../types/socrata';
import type { ZendeskTicket } from '../types/zendesk';

const DAY = 86_400_000;
const T = 1_800_000_000_000;

const socrata = (over: Partial<SocrataCase> = {}): SocrataCase => ({
  caseId: 'c1', caseNumber: 'CAS-1', title: 'S', status: 'Active', priority: null, assignee: 'Alex Demo', customer: 'City', product: null,
  createdDate: '', createdTimestamp: T - DAY, modifiedDate: '', modifiedTimestamp: T, url: '#', lastScraped: T, ...over,
});
const dynamics = (over: Partial<CaseData> = {}): CaseData => ({
  caseId: 'c1', title: 'D', status: 'In Progress', priority: null, modifiedBy: null, product: null, createdOn: null, createdOnTimestamp: T - 2 * DAY,
  url: '#', lastScraped: T, assignedTo: 'Sam Sample', ...over,
});
const ticket = (over: Partial<ZendeskTicket> = {}): ZendeskTicket => ({
  ticketId: '77', subject: 'Z', status: 'open', requester: 'Pat', organization: null, assignee: 'Alex Demo', requested: '', requestedTimestamp: T - 3 * DAY,
  url: '#', lastScraped: T, ...over,
});

describe('isClosedStatus', () => {
  it.each([
    ['crm', 'Closed', true],
    ['crm', 'closed', true],
    ['crm', 'Resolved', false], // unchanged CRM semantics: only "Closed" counts as closed
    ['crm', 'Active', false],
    ['zendesk', 'closed', true],
    ['zendesk', 'solved', true],
    ['zendesk', 'open', false],
    ['zendesk', 'pending', false],
  ] as const)('%s %s -> %s', (source, status, expected) => {
    expect(isClosedStatus(source, status)).toBe(expected);
  });
});

describe('buildDashboardCases', () => {
  it('maps Socrata feed cases to CRM items', () => {
    expect(buildDashboardCases({ socrata: [socrata()], dynamics: [], zendesk: [] })).toEqual([
      { id: 'crm:c1', source: 'crm', status: 'Active', assignee: 'Alex Demo', createdTimestamp: T - DAY },
    ]);
  });

  it('counts a case once when it is both in the feed and scraped from the CRM, preferring the scraped data', () => {
    const items = buildDashboardCases({ socrata: [socrata()], dynamics: [dynamics()], zendesk: [] });
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ id: 'crm:c1', source: 'crm', status: 'In Progress', assignee: 'Sam Sample', createdTimestamp: T - 2 * DAY });
  });

  it('includes scraped CRM cases that are not in the feed, so the Dashboard works with the feed off', () => {
    const items = buildDashboardCases({ socrata: [], dynamics: [dynamics({ caseId: 'only-crm' })], zendesk: [] });
    expect(items.map((i) => i.id)).toEqual(['crm:only-crm']);
  });

  it('falls back to the feed timestamp/assignee when the scraped case lacks them', () => {
    const items = buildDashboardCases({
      socrata: [socrata({ assignee: 'Feed Person' })],
      dynamics: [dynamics({ assignedTo: null, modifiedBy: null, createdOnTimestamp: undefined })],
      zendesk: [],
    });
    expect(items[0]).toMatchObject({ assignee: 'Feed Person', createdTimestamp: T - DAY });
  });

  it('maps Zendesk tickets with their requested time and assignee', () => {
    expect(buildDashboardCases({ socrata: [], dynamics: [], zendesk: [ticket()] })).toEqual([
      { id: 'zendesk:77', source: 'zendesk', status: 'open', assignee: 'Alex Demo', createdTimestamp: T - 3 * DAY },
    ]);
  });

  it('keeps a Zendesk ticket and a CRM case with the same number as separate items', () => {
    const items = buildDashboardCases({ socrata: [socrata({ caseId: '77' })], dynamics: [], zendesk: [ticket({ ticketId: '77' })] });
    expect(items.map((i) => i.id).sort()).toEqual(['crm:77', 'zendesk:77']);
  });
});
