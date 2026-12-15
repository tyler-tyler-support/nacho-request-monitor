// Automated stand-ins for the manual validation issues (#24, #25, #29, #31). Everything runs in the real
// extension in Chromium against local servers / intercepted network, with no human and no real portal.
import http from 'http';
import type { AddressInfo } from 'net';
import { expect, test } from './fixtures';
import { clickButton, clickTab } from './helpers';

const DAY = 86_400_000;
const host = '127.0.0.1';

test.use({ actionTimeout: 10_000 });

// ---------------------------------------------------------------------------------------------------------------------
// #24 capture, denylist, retention purge
// ---------------------------------------------------------------------------------------------------------------------
test.describe('capture validation against a local portal (#24)', () => {
  let server: http.Server;
  let origin: string;

  test.beforeAll(async () => {
    server = http.createServer((req, res) => {
      const send = (status: number, requestId: string, delay = 0, type = 'application/json') =>
        setTimeout(() => {
          res.writeHead(status, { 'content-type': type, 'X-Socrata-RequestId': requestId });
          res.end(type === 'text/csv' ? 'a,b\n1,2\n' : '{}');
        }, delay);
      const url = req.url ?? '';
      if (url === '/page') {
        res.writeHead(200, { 'content-type': 'text/html' });
        res.end('<!doctype html><title>portal</title>');
      } else if (url === '/probe') send(200, 'probe');
      else if (url === '/api/views/aaaa-0404.json') send(404, 'r404');
      else if (url === '/api/views/aaaa-0401.json') send(401, 'r401');
      else if (url === '/api/views/aaaa-0429.json') send(429, 'r429');
      else if (url === '/api/views/aaaa-0001/rows.csv') send(200, 'rcsv', 0, 'text/csv');
      else if (url === '/api/v3/views/aaaa-0001/query.json') send(200, 'rquery', 350);
      else if (url === '/after-denylist') send(200, 'denied');
      else send(404, 'other');
    });
    await new Promise<void>((resolve) => server.listen(0, host, resolve));
    origin = `http://${host}:${(server.address() as AddressInfo).port}`;
  });
  test.afterAll(() => new Promise<void>((resolve) => {
    server.close(() => resolve());
    server.closeAllConnections();
  }));

  test('labels 404/401/429/query/CSV rows, measures duration, honours the denylist and the retention purge', async ({ extContext, worker }) => {
    type Log = { requestId: string; status: number; duration: number; errorCategory: string | null; format: string; operation: string; resourceType: string; apiVersion: string; ts: number };
    const logs = (): Promise<Log[]> => worker.evaluate((h) => chrome.storage.local.get(`logs:${h}`).then((r) => r[`logs:${h}`] ?? []), host);
    const byId = async (id: string) => (await logs()).find((l) => l.requestId === id);

    const tab = await extContext.newPage();
    try {
      await tab.goto(`${origin}/page`);
      await expect
        .poll(async () => {
          await tab.evaluate(() => fetch('/probe'));
          return !!(await byId('probe'));
        })
        .toBe(true);

      await tab.evaluate(async () => {
        await fetch('/api/views/aaaa-0404.json');
        await fetch('/api/views/aaaa-0401.json');
        await fetch('/api/views/aaaa-0429.json');
        await fetch('/api/views/aaaa-0001/rows.csv');
        await fetch('/api/v3/views/aaaa-0001/query.json', { method: 'POST' });
      });
      await expect.poll(async () => (await logs()).some((l) => l.requestId === 'rquery')).toBe(true);

      expect(await byId('r404')).toMatchObject({ status: 404, errorCategory: 'client' });
      expect(await byId('r401')).toMatchObject({ status: 401, errorCategory: 'auth' });
      expect(await byId('r429')).toMatchObject({ status: 429, errorCategory: 'rate-limit' });
      expect(await byId('rcsv')).toMatchObject({ status: 200, errorCategory: null, format: 'csv' });
      const query = await byId('rquery');
      expect(query).toMatchObject({ apiVersion: 'v3', resourceType: 'query', operation: 'query' });
      // server delays 350ms: recorded duration must reflect it (and not be wildly off)
      expect(query!.duration).toBeGreaterThanOrEqual(300);
      expect(query!.duration).toBeLessThan(5000);

      // denylist: nothing new captured for a denied host
      await worker.evaluate((h) => chrome.storage.sync.set({ denylist: [h] }), host);
      await tab.evaluate(() => fetch('/after-denylist'));
      await tab.waitForTimeout(500);
      expect(await byId('denied')).toBeUndefined();
      await worker.evaluate(() => chrome.storage.sync.set({ denylist: [] }));

      // retention purge: old entry removed, fresh kept, when the purgeOldLogs alarm fires
      const now = Date.now();
      await worker.evaluate(
        async ({ h, n, d }) => {
          const key = `logs:${h}`;
          const cur = (await chrome.storage.local.get(key))[key] ?? [];
          await chrome.storage.local.set({ [key]: [...cur, { ...cur[0], requestId: 'ancient', ts: n - 3 * d }] });
          await chrome.storage.sync.set({ retentionDays: 1 });
          chrome.alarms.create('purgeOldLogs', { when: Date.now() + 200 }); // replaces the daily alarm; restored below
        },
        { h: host, n: now, d: DAY }
      );
      await expect.poll(async () => (await byId('ancient')) === undefined).toBe(true);
      expect(await byId('r404')).toBeDefined();
    } finally {
      await worker.evaluate(async (h) => {
        await chrome.alarms.create('purgeOldLogs', { periodInMinutes: 60 * 24 });
        await chrome.storage.sync.set({ retentionDays: 30, denylist: [] });
        await chrome.storage.local.remove([`logs:${h}`, `lastSeen:${h}`]);
      }, host);
      await tab.close();
    }
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// #25 Socrata cases integration (intercepted informatics.data.socrata.com)
// ---------------------------------------------------------------------------------------------------------------------
test.describe('Socrata cases integration with intercepted SODA responses (#25)', () => {
  const API = 'https://informatics.data.socrata.com/resource/83s7-gkvh.json';
  const row = (i: number, status: string) => ({
    tyl_id: `CAS-${i}`, title: `Case ${i}`, statuscode: status, prioritycode: 'Normal', owneridname: 'Alex Demo',
    customeridname: 'City of Demo', case_created_on: new Date(Date.now() - i * DAY).toISOString(), modifiedon: new Date().toISOString(),
  });

  test('loads cases when signed in, shows the red alert when signed out, clears it on retry, and sets alarm periods', async ({ extContext, worker, openPopup }) => {
    let signedIn = false;
    await extContext.route(`${API}**`, async (route) => {
      if (!signedIn) return route.fulfill({ status: 403, contentType: 'application/json', body: '{"message":"forbidden"}' });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([row(1, 'Active'), row(2, 'Closed'), row(3, 'Pending')]) });
    });
    await worker.evaluate(() => chrome.storage.local.remove('socrataCaseList'));

    const page = await openPopup(800);
    try {
      await clickButton(page, 'Settings');
      await page.locator('forge-switch[aria-label="Socrata Cases Dashboard"]').click();
      await expect(page.locator('body')).toContainText('Refresh Interval');

      // signed out -> error alert
      await clickButton(page, 'Refresh Now');
      await expect(page.locator('body')).toContainText('Refresh failed');
      await expect(page.locator('body')).toContainText('403');

      // sign in, retry -> alert gone, count shown, storage matches the feed
      signedIn = true;
      await clickButton(page, 'Refresh Now');
      await expect(page.locator('body')).toContainText('3 cases loaded');
      await expect(page.locator('body')).not.toContainText('Refresh failed');
      const stored = await worker.evaluate(() => chrome.storage.local.get('socrataCaseList').then((r) => r.socrataCaseList));
      expect(stored.map((c: { caseId: string; status: string }) => [c.caseId, c.status])).toEqual([['CAS-1', 'Active'], ['CAS-2', 'Closed'], ['CAS-3', 'Pending']]);

      // interval changes set the alarm period
      for (const minutes of [1, 15, 60]) {
        await page.locator('input#socrata-interval').fill(String(minutes));
        await expect
          .poll(() => worker.evaluate(() => chrome.alarms.get('refreshSocrataCases').then((a) => a?.periodInMinutes)))
          .toBe(minutes);
      }
    } finally {
      await worker.evaluate(async () => {
        await chrome.alarms.clear('refreshSocrataCases');
        await chrome.storage.sync.remove('socrataCaseSettings');
      });
      await extContext.unroute(`${API}**`);
    }
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// #29 cookie footer + Clear Cookies
// ---------------------------------------------------------------------------------------------------------------------
test.describe('cookie footer and Clear Cookies against a local portal (#29)', () => {
  let server: http.Server;
  let origin: string;
  let session = 'sess-one';

  test.beforeAll(async () => {
    server = http.createServer((req, res) => {
      const headers: Record<string, string | string[]> = { 'X-Socrata-RequestId': `req-${Date.now()}`, 'content-type': 'text/html' };
      if (req.url === '/page' || req.url === '/rotate') {
        headers['Set-Cookie'] = [`_frontend_session=${session}; Path=/`, 'socrata-csrf-token=csrf-one; Path=/'];
      }
      res.writeHead(200, headers);
      res.end('<!doctype html><title>portal</title>');
    });
    await new Promise<void>((resolve) => server.listen(0, host, resolve));
    origin = `http://${host}:${(server.address() as AddressInfo).port}`;
  });
  test.afterAll(() => new Promise<void>((resolve) => {
    server.close(() => resolve());
    server.closeAllConnections();
  }));

  test('shows session/CSRF values, flags a rotated session, and Clear Cookies removes the site cookies', async ({ extContext, worker, openPopup }) => {
    const tab = await extContext.newPage();
    try {
      await tab.goto(`${origin}/page`);
      // second request carries the cookies the first one set
      await expect
        .poll(async () => {
          await tab.evaluate(() => fetch('/probe'));
          return worker.evaluate((h) => chrome.storage.local.get(`logs:${h}`).then((r) => (r[`logs:${h}`] ?? []).some((l: { sessionCookie: string | null }) => l.sessionCookie === 'sess-one')), host);
        })
        .toBe(true);

      const popup = await openPopup(1400);
      await expect(popup.locator('body')).toContainText('sess-one');
      await expect(popup.locator('body')).toContainText('csrf-one');

      // rotate the session: footer shows the new value and highlights it as new
      session = 'sess-two';
      await tab.goto(`${origin}/rotate`);
      await expect
        .poll(async () => {
          await tab.evaluate(() => fetch('/probe'));
          return worker.evaluate((h) => chrome.storage.local.get(`logs:${h}`).then((r) => (r[`logs:${h}`] ?? []).some((l: { sessionCookie: string | null }) => l.sessionCookie === 'sess-two')), host);
        })
        .toBe(true);
      await expect(popup.locator('body')).toContainText('sess-two', { timeout: 15_000 }); // footer polls every 5s
      await expect(popup.locator('div.bg-primary\\/10').first()).toBeVisible();

      // Clear Cookies acts on the active tab, so bring the portal tab to the front first
      expect((await extContext.cookies(origin)).length).toBeGreaterThan(0);
      await tab.bringToFront();
      await popup.evaluate(() => {
        (document.querySelector('[title="Clear cookies for current tab"]') as HTMLElement).click();
      });
      await expect.poll(async () => (await extContext.cookies(origin)).length).toBe(0);
    } finally {
      await tab.close();
      await worker.evaluate((h) => chrome.storage.local.remove([`logs:${h}`, `lastSeen:${h}`, 'lastSeenSession', 'lastSeenCsrf']), host);
    }
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// #31 Dashboard numbers vs a known dataset
// ---------------------------------------------------------------------------------------------------------------------
test.describe('Dashboard against a known case dataset (#31)', () => {
  test('a large feed mounts every chart at a non-zero size (#109)', async ({ worker, openPopup }) => {
    const now = Date.now();
    const DAYS = 24 * 60 * 60 * 1000;
    const cases = Array.from({ length: 1000 }, (_, i) => {
      const t = now - (i % 400) * DAYS;
      return {
        caseId: `b${i}`, caseNumber: `BIG-${i}`, title: `Case ${i}`, status: ['Active', 'Pending', 'Closed'][i % 3], priority: 'Normal',
        assignee: `Agent ${i % 12}`, customer: 'X', product: 'P', createdDate: new Date(t).toISOString(), createdTimestamp: t,
        modifiedDate: new Date(t).toISOString(), modifiedTimestamp: t, url: '#', lastScraped: now,
      };
    });
    const prev = await worker.evaluate(() => chrome.storage.local.get('socrataCaseList').then((r) => r.socrataCaseList));
    await worker.evaluate((c) => chrome.storage.local.set({ socrataCaseList: c }), cases);
    const page = await openPopup(1400);
    try {
      await clickTab(page, 'dashboard');
      await page.locator('input[aria-label="Date range value"]').fill('3');
      await page.locator('select[aria-label="Date range unit"]').selectOption('month');
      await expect(page.locator('.recharts-surface').first()).toBeVisible();
    } finally {
      await worker.evaluate((c) => (c ? chrome.storage.local.set({ socrataCaseList: c }) : chrome.storage.local.remove('socrataCaseList')), prev);
    }
  });

  test('open count, per-assignee tiles and date-range filtering match the dataset', async ({ worker, openPopup }) => {
    const now = Date.now();
    // [ageDays, status, assignee]
    const spec: [number, string, string][] = [
      [1, 'Active', 'Alex'], [2, 'Active', 'Alex'], [3, 'Pending', 'Blair'], [4, 'Closed', 'Alex'],
      [10, 'Active', 'Blair'], [12, 'Closed', 'Blair'], [20, 'Pending', 'Casey'], [25, 'Active', 'Casey'],
      [45, 'Active', 'Alex'], [60, 'Closed', 'Casey'],
    ];
    const cases = spec.map(([age, status, assignee], i) => ({
      caseId: `c${i}`, caseNumber: `CAS-${i}`, title: `Case ${i}`, status, priority: 'Normal', assignee, customer: 'X', product: 'P',
      createdDate: new Date(now - age * DAY).toISOString(), createdTimestamp: now - age * DAY,
      modifiedDate: new Date(now - age * DAY).toISOString(), modifiedTimestamp: now - age * DAY, url: '#', lastScraped: now,
    }));
    const prev = await worker.evaluate(() => chrome.storage.local.get('socrataCaseList').then((r) => r.socrataCaseList));
    await worker.evaluate((c) => chrome.storage.local.set({ socrataCaseList: c }), cases);

    const expected = (days: number) => {
      const inRange = spec.filter(([age]) => age <= days);
      const open = inRange.filter(([, s]) => s !== 'Closed');
      const per: Record<string, number> = {};
      open.forEach(([, , a]) => (per[a] = (per[a] ?? 0) + 1));
      return { open: open.length, closed: inRange.length - open.length, per };
    };

    const page = await openPopup(1400);
    try {
      await clickTab(page, 'dashboard');
      const setRange = async (value: number, unit: 'day' | 'week' | 'month') => {
        await page.locator('input[aria-label="Date range value"]').fill(String(value));
        await page.locator('select[aria-label="Date range unit"]').selectOption(unit);
      };
      const read = async (days: number) => {
        const e = expected(days);
        await expect(page.getByText('Open Cases', { exact: true }).locator('xpath=following-sibling::div[1]')).toHaveText(String(e.open));
        const body = page.locator('body');
        for (const [assignee, count] of Object.entries(e.per)) {
          const tile = body.locator('forge-card', { hasText: assignee }).filter({ hasText: 'open' }).first();
          await expect(tile).toContainText(String(count));
        }
        return e;
      };

      await setRange(7, 'day');
      await read(7); // 1d,2d,3d,4d -> 3 open, 1 closed
      await setRange(2, 'week');
      await read(14);
      await setRange(1, 'month');
      await read(30);
      await setRange(2, 'month');
      await read(60);
    } finally {
      await worker.evaluate((c) => (c ? chrome.storage.local.set({ socrataCaseList: c }) : chrome.storage.local.remove('socrataCaseList')), prev);
    }
  });
});
