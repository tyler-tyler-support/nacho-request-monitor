// Request capture driven by a recorded, sanitized HAR (#87): the portal is replayed with routeFromHAR, so no live portal or server.
// The HAR is default-deny sanitized: no cookies, no auth headers, no customer data, host portal.example.test.
import path from 'path';
import { expect, test } from './fixtures';

const HAR = path.resolve(__dirname, 'har/portal.har');
const host = 'portal.example.test';

test.describe('request capture from a replayed HAR (#87)', () => {
  test('captures the replayed responses that carry X-Socrata-RequestId and skips the rest', async ({ extContext, worker }) => {
    type Log = { requestId: string };
    const storedLogs = (): Promise<Log[]> => worker.evaluate((h) => chrome.storage.local.get(`logs:${h}`).then((r) => r[`logs:${h}`] ?? []), host);

    const tab = await extContext.newPage();
    try {
      await tab.routeFromHAR(HAR, { notFound: 'abort' });
      await tab.goto(`https://${host}/page`);
      await expect
        .poll(async () => {
          await tab.evaluate(() => fetch('/probe'));
          return (await storedLogs()).some((l) => l.requestId === 'probe-1');
        })
        .toBe(true);

      await tab.evaluate(async () => {
        await fetch('/api/views/abcd-1234/rows.json');
        await fetch('/api/noheader');
      });
      await expect.poll(async () => (await storedLogs()).some((l) => l.requestId === 'boom-1')).toBe(true);
      const logs = await storedLogs();
      expect([...new Set(logs.map((l) => l.requestId))].sort()).toEqual(['boom-1', 'probe-1']);
      expect(logs.find((l) => l.requestId === 'boom-1')).toMatchObject({
        status: 500, method: 'GET', domain: host, errorCategory: 'server', apiVersion: 'v2.0', resourceType: 'data', operation: 'read', format: 'json',
      });
    } finally {
      await tab.close();
      await worker.evaluate((h) => chrome.storage.local.remove([`logs:${h}`, `lastSeen:${h}`]), host);
    }
  });
});
