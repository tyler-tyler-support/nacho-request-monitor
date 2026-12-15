// Live validation of the Socrata cases feed (#25) and Dashboard numbers (#31) with a real signed-in session.
// Auth: set SOCRATA_KEY_ID and SOCRATA_KEY_SECRET (an API key pair); the test adds HTTP Basic auth to requests for
// informatics.data.socrata.com. Skipped when they are unset. This does not exercise the cookie (credentials: 'include') path.
import { expect, test } from './fixtures';
import { clickButton, clickTab } from './helpers';

const DATASET = 'https://informatics.data.socrata.com/resource/83s7-gkvh.json?$limit=1000&$order=modifiedon DESC';
const DAY = 86_400_000;
type Row = { statuscode?: string; owneridname?: string; case_created_on?: string };

test.describe('live Socrata cases feed', () => {
  test('refresh uses the real session: loads cases, fails and recovers when signed out, matches the dataset (#25, #31)', async ({ extContext, worker, openPopup }) => {
    const { SOCRATA_KEY_ID: id, SOCRATA_KEY_SECRET: secret } = process.env;
    test.skip(!id || !secret, 'set SOCRATA_KEY_ID and SOCRATA_KEY_SECRET to run against informatics.data.socrata.com');
    const authorization = `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`;
    let authed = true;
    await extContext.route('https://informatics.data.socrata.com/**', (route) =>
      route.continue(authed ? { headers: { ...route.request().headers(), authorization } } : undefined)
    );
    const res = await extContext.request.get(DATASET, { headers: { authorization } });
    expect(res.ok(), `dataset readable with the key (status ${res.status()})`).toBe(true);
    const rows: Row[] = await res.json();
    expect(rows.length).toBeGreaterThan(0);

    await worker.evaluate(async () => {
      await chrome.storage.local.remove('socrataCaseList');
      await chrome.storage.sync.remove('socrataCaseSettings');
    });
    const page = await openPopup(1400);
    try {
      await clickButton(page, 'Settings');
      await page.locator('forge-switch[aria-label="Socrata Cases Dashboard"]').click();
      await expect(page.locator('body')).toContainText('Refresh Interval');

      // signed in: cases load and the count equals the dataset
      await clickButton(page, 'Refresh Now');
      await expect(page.locator('body')).toContainText(`${rows.length} cases loaded`);
      await expect(page.locator('body')).not.toContainText('Refresh failed');

      // signed out: no credentials, refresh must fail visibly
      authed = false;
      await clickButton(page, 'Refresh Now');
      await expect(page.locator('body')).toContainText('Refresh failed');

      // signed in again: retry clears the alert
      authed = true;
      await clickButton(page, 'Refresh Now');
      await expect(page.locator('body')).not.toContainText('Refresh failed');
      await expect(page.locator('body')).toContainText(`${rows.length} cases loaded`);

      // Dashboard vs the raw dataset, two date ranges
      await clickTab(page, 'dashboard');
      const expected = (days: number) => {
        const since = Date.now() - days * DAY;
        const inRange = rows.filter((r) => r.case_created_on && new Date(r.case_created_on).getTime() >= since);
        const open = inRange.filter((r) => (r.statuscode ?? '').toLowerCase() !== 'closed');
        const per: Record<string, number> = {};
        open.forEach((r) => { const a = r.owneridname || 'Unassigned'; per[a] = (per[a] ?? 0) + 1; });
        return { open: open.length, per };
      };
      for (const [value, unit, days] of [[30, 'day', 30], [3, 'month', 90]] as const) {
        await page.locator('input[aria-label="Date range value"]').fill(String(value));
        await page.locator('select[aria-label="Date range unit"]').selectOption(unit);
        const e = expected(days);
        await expect(page.getByText('Open Cases', { exact: true }).locator('xpath=following-sibling::div[1]')).toHaveText(String(e.open));
        for (const [assignee, count] of Object.entries(e.per).slice(0, 8)) {
          await expect(page.locator(`xpath=//div[@title=${JSON.stringify(assignee)}]/following-sibling::div[1]`).first()).toHaveText(String(count));
        }
      }
    } finally {
      await extContext.unroute('https://informatics.data.socrata.com/**');
      await worker.evaluate(async () => {
        await chrome.alarms.clear('refreshSocrataCases');
        await chrome.storage.sync.remove('socrataCaseSettings');
      });
    }
  });
});
