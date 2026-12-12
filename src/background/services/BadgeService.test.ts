import { badgeText, badgeTextForDomain, countUnseenErrors, MAX_BADGE, type BadgeDeps } from './BadgeService';
import type { LogEntry } from '@shared/types';

const log = (status: number, ts: number): LogEntry => ({
  url: 'https://demo.data.socrata.com/api/views/abcd-1234',
  method: 'GET',
  status,
  ts,
  requestId: `r-${status}-${ts}`,
  domain: 'demo.data.socrata.com',
  duration: 10,
  sessionCookie: null,
  csrfToken: null,
  apiVersion: 'v2.0',
  resourceType: 'view',
  operation: 'read',
  format: 'json',
  errorCategory: null,
});

describe('countUnseenErrors', () => {
  it('counts only errors (>= 400), matching the Errors tab, that are newer than lastSeen', () => {
    const logs = [log(500, 200), log(404, 150), log(200, 300), log(302, 300), log(401, 50), log(503, 100)];
    // lastSeen = 100: 500@200 and 404@150 are unseen; 503@100 is not newer; 200/302 are not errors; 401@50 is old
    expect(countUnseenErrors(logs, 100)).toBe(2);
  });

  it('counts everything as unseen when the host was never viewed (lastSeen 0)', () => {
    expect(countUnseenErrors([log(500, 1), log(404, 2), log(200, 3)], 0)).toBe(2);
  });

  it('is 0 for no logs', () => {
    expect(countUnseenErrors([], 0)).toBe(0);
  });
});

describe('badgeText', () => {
  it.each([
    [0, ''],
    [-1, ''],
    [1, '1'],
    [42, '42'],
    [MAX_BADGE, String(MAX_BADGE)],
    [MAX_BADGE + 1, `${MAX_BADGE}+`],
  ])('%i -> %j', (count, expected) => {
    expect(badgeText(count)).toBe(expected);
  });
});

describe('badgeTextForDomain', () => {
  const deps = (over: Partial<BadgeDeps> = {}): BadgeDeps => ({
    getLogs: async () => [log(500, 200), log(404, 300)],
    getLastSeen: async () => 0,
    isDenylisted: async () => false,
    ...over,
  });

  it('shows the unseen error count for the tab host', async () => {
    expect(await badgeTextForDomain('demo.data.socrata.com', deps())).toBe('2');
  });

  it('clears the badge for tabs without a monitored host', async () => {
    expect(await badgeTextForDomain(undefined, deps())).toBe('');
  });

  it('clears the badge for ignored (denylisted) hosts', async () => {
    expect(await badgeTextForDomain('demo.data.socrata.com', deps({ isDenylisted: async () => true }))).toBe('');
  });

  it('clears the badge once the logs have been seen', async () => {
    expect(await badgeTextForDomain('demo.data.socrata.com', deps({ getLastSeen: async () => 1000 }))).toBe('');
  });

  it('asks for the logs and last-seen time of the right host', async () => {
    const getLogs = jest.fn(async () => []);
    const getLastSeen = jest.fn(async () => 0);
    await badgeTextForDomain('a.example.gov', deps({ getLogs, getLastSeen }));
    expect(getLogs).toHaveBeenCalledWith('a.example.gov');
    expect(getLastSeen).toHaveBeenCalledWith('a.example.gov');
  });
});
