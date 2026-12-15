/**
 * @jest-environment node
 */
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { SocrataCaseService } from './SocrataCaseService';

const ENDPOINT = 'https://informatics.data.socrata.com/resource/83s7-gkvh.json';

const rows = [
  { tyl_id: 'CAS-1', title: 'Slow dataset load', statuscode: 'Active', prioritycode: 'High', owneridname: 'Agent A', customeridname: 'City X', case_created_on: '2026-01-02T00:00:00.000', modifiedon: '2026-01-03T00:00:00.000' },
  { tyl_id: 'CAS-2', title: 'Export fails', statuscode: 'Closed', owneridname: 'Agent B', case_created_on: '2026-01-01T00:00:00.000', modifiedon: '2026-01-04T00:00:00.000' },
];

const server = setupServer();
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe('SocrataCaseService against a mocked SODA API (MSW)', () => {
  it('requests the limited, ordered feed with JSON accept and parses the rows', async () => {
    let seen: URL | undefined;
    let accept: string | null = null;
    server.use(
      http.get(ENDPOINT, ({ request }) => {
        seen = new URL(request.url);
        accept = request.headers.get('accept');
        return HttpResponse.json(rows);
      })
    );
    const cases = await new SocrataCaseService().fetchCases();
    expect(seen?.searchParams.get('$limit')).toBe('1000');
    expect(seen?.searchParams.get('$order')).toBe('modifiedon DESC');
    expect(accept).toBe('application/json');
    expect(cases.map((c) => [c.caseId, c.status, c.assignee])).toEqual([
      ['CAS-1', 'Active', 'Agent A'],
      ['CAS-2', 'Closed', 'Agent B'],
    ]);
    expect(cases[1].priority).toBeNull();
  });

  it('sends the assignee filter as a $where clause for fetchCasesForUser', async () => {
    let where: string | null = null;
    server.use(
      http.get(ENDPOINT, ({ request }) => {
        where = new URL(request.url).searchParams.get('$where');
        return HttpResponse.json([rows[0]]);
      })
    );
    const cases = await new SocrataCaseService().fetchCasesForUser('Agent A');
    expect(where).toBe("assigned_to='Agent A'");
    expect(cases).toHaveLength(1);
  });

  it('returns an empty list for an empty feed', async () => {
    server.use(http.get(ENDPOINT, () => HttpResponse.json([])));
    await expect(new SocrataCaseService().fetchCases()).resolves.toEqual([]);
  });

  it.each([
    [401, 'API returned 401'],
    [403, 'API returned 403'],
    [500, 'API returned 500'],
  ])('rejects with the status on HTTP %i (signed-out / forbidden / server error)', async (status, message) => {
    server.use(http.get(ENDPOINT, () => new HttpResponse(null, { status })));
    await expect(new SocrataCaseService().fetchCases()).rejects.toThrow(message);
  });

  it('rejects on a network failure', async () => {
    server.use(http.get(ENDPOINT, () => HttpResponse.error()));
    await expect(new SocrataCaseService().fetchCases()).rejects.toThrow();
  });
});
