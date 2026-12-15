// Live validation against a public Socrata portal (no login needed): real traffic, real headers, real cookies.
// Covers #24 (capture, labels, duration vs the browser's own timing) and #29 (real session/CSRF cookies, Clear Cookies).
import { expect, test } from './fixtures';

const PORTAL = 'https://data.cityofchicago.org';
const DATASET = 'ijzp-q8t2';
const ROOT = 'data.cityofchicago.org';
const HOST = ROOT;

type Log = { url: string; requestId: string; status: number; duration: number; errorCategory: string | null; apiVersion: string; resourceType: string; operation: string; format: string; sessionCookie: string | null; csrfToken: string | null };

test.describe('live public portal', () => {
  test('captures and labels real traffic, durations match the browser timing, cookies appear and Clear Cookies signs out (#24, #29)', async ({ extContext, worker, openPopup }) => {
    const logs = (): Promise<Log[]> => worker.evaluate((r) => chrome.storage.local.get(`logs:${r}`).then((o) => o[`logs:${r}`] ?? []), ROOT);
    await worker.evaluate((r) => chrome.storage.local.remove(`logs:${r}`), ROOT);

    const tab = await extContext.newPage();
    try {
      await tab.goto(`${PORTAL}/d/${DATASET}`, { waitUntil: 'domcontentloaded' });
      // the worker learns the tab's host asynchronously; keep requesting until real traffic is captured
      await expect
        .poll(async () => {
          await tab.evaluate((d) => fetch(`/api/views/${d}.json`).then((r) => r.text()), DATASET);
          return (await logs()).length;
        }, { timeout: 30_000 })
        .toBeGreaterThan(0);

      const calls: Record<string, string> = {
        ok: `/api/views/${DATASET}.json`,
        notFound: '/api/views/aaaa-0000.json',
        csv: `/resource/${DATASET}.csv?$limit=5`,
        query: `/resource/${DATASET}.json?$limit=3`,
      };
      const timings = await tab.evaluate(async (c) => {
        const out: Record<string, number> = {};
        for (const [k, p] of Object.entries(c)) {
          await (await fetch(p)).text();
          const e = performance.getEntriesByType('resource').filter((r) => r.name.endsWith(p)).pop() as PerformanceResourceTiming;
          out[k] = e.responseStart - e.requestStart; // time to first byte: what DevTools shows as waiting
        }
        return out;
      }, calls);
      await expect.poll(async () => (await logs()).filter((l) => Object.values(calls).some((p) => l.url.endsWith(p))).length).toBeGreaterThanOrEqual(4);
      const rows = await logs();
      const find = (p: string) => rows.filter((l) => l.url.endsWith(p)).pop()!;

      expect(find(calls.ok)).toMatchObject({ status: 200, errorCategory: null, resourceType: 'data', operation: 'read', format: 'json' });
      expect(find(calls.notFound)).toMatchObject({ status: 404, errorCategory: 'client' });
      expect(find(calls.csv)).toMatchObject({ status: 200, format: 'csv' });
      expect(find(calls.query)).toMatchObject({ status: 200, format: 'json' });
      for (const [k, p] of Object.entries(calls)) {
        const d = find(p).duration;
        // extension timing spans request start to response headers; allow generous skew vs browser TTFB
        expect(d, `${k} duration`).toBeGreaterThanOrEqual(0);
        expect(Math.abs(d - timings[k]), `${k}: ext ${d}ms vs browser ${Math.round(timings[k])}ms`).toBeLessThan(500);
      }

      // #29: real session / CSRF cookies, shown in the footer, and Clear Cookies drops them
      // An anonymous visit gets socrata-csrf-token (host-only) plus analytics cookies on the parent domain; no
      // _frontend_session until someone signs in.
      const csrf = (await logs()).map((l) => l.csrfToken).filter(Boolean).pop();
      expect(csrf, 'footer source: socrata-csrf-token captured from real requests').toBeTruthy();
      const popup = await openPopup(1400);
      await expect(popup.locator('body')).toContainText(csrf!.slice(0, 12));
      await tab.bringToFront();
      await popup.evaluate(() => (document.querySelector('[title="Clear cookies for current tab"]') as HTMLElement).click());
      await tab.goto('about:blank'); // stop the page re-setting cookies while we check
      // Clear Cookies removes the host's own cookies (the sign-in ones); parent-domain cookies like _ga stay
      await expect.poll(async () => (await extContext.cookies(PORTAL)).filter((c) => c.domain === HOST).map((c) => c.name)).toEqual([]);
          } finally {
      await tab.close();
      await worker.evaluate((r) => chrome.storage.local.remove([`logs:${r}`, `lastSeen:${r}`]), ROOT);
    }
  });

  test('denylisting the portal hostname stops capture (#24)', async ({ extContext, worker }) => {
    const count = () => worker.evaluate((r) => chrome.storage.local.get(`logs:${r}`).then((o) => (o[`logs:${r}`] ?? []).length), ROOT);
    await worker.evaluate((r) => chrome.storage.local.remove(`logs:${r}`), ROOT);
    const tab = await extContext.newPage();
    try {
      await tab.goto(`${PORTAL}/d/${DATASET}`, { waitUntil: 'domcontentloaded' });
      await expect.poll(async () => { await tab.evaluate((d) => fetch(`/api/views/${d}.json`).then((r) => r.text()), DATASET); return count(); }).toBeGreaterThan(0);
      await worker.evaluate((h) => chrome.storage.sync.set({ denylist: [h] }), HOST);
      const before = await count();
      for (let i = 0; i < 3; i++) await tab.evaluate((d) => fetch(`/api/views/${d}.json`).then((r) => r.text()), DATASET);
      await tab.waitForTimeout(1500);
      expect(await count(), 'no new rows while the hostname is denylisted').toBe(before);
    } finally {
      await worker.evaluate(() => chrome.storage.sync.set({ denylist: [] }));
      await worker.evaluate((r) => chrome.storage.local.remove(`logs:${r}`), ROOT);
      await tab.close();
    }
  });
});
