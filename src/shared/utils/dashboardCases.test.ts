import { buildDashboardCases, isClosedStatus } from './dashboardCases';
import type { SocrataCase } from '../types/socrata';

const DAY = 86_400_000;
const T = 1_800_000_000_000;

const socrata = (over: Partial<SocrataCase> = {}): SocrataCase => ({
  caseId: 'c1', caseNumber: 'CAS-1', title: 'S', status: 'Active', priority: null, assignee: 'Alex Demo', customer: 'City', product: null,
  createdDate: '', createdTimestamp: T - DAY, modifiedDate: '', modifiedTimestamp: T, url: '#', lastScraped: T, ...over,
});

describe('isClosedStatus', () => {
  it.each([
    ['Closed', true],
    ['closed', true],
    ['Resolved', false], // only "Closed" counts as closed
    ['Active', false],
    [null, false],
    [undefined, false],
  ] as const)('%s -> %s', (status, expected) => {
    expect(isClosedStatus(status)).toBe(expected);
  });
});

describe('buildDashboardCases', () => {
  it('maps Socrata feed cases to dashboard items', () => {
    expect(buildDashboardCases({ socrata: [socrata()] })).toEqual([
      { id: 'crm:c1', status: 'Active', assignee: 'Alex Demo', createdTimestamp: T - DAY },
    ]);
  });

  it('returns nothing for an empty feed', () => {
    expect(buildDashboardCases({ socrata: [] })).toEqual([]);
  });

  it('keeps cases with different ids as separate items', () => {
    expect(buildDashboardCases({ socrata: [socrata(), socrata({ caseId: 'c2' })] })).toHaveLength(2);
  });
});
