// Real-browser tests: load the built extension (dist/) in Chromium. Run with `npm run test:e2e`.
// Console errors, exceptions, CSP blocks and failed requests on extension pages fail every test (see fixtures.ts).
import fs from 'fs';
import os from 'os';
import path from 'path';
import http from 'http';
import type { AddressInfo } from 'net';
import { expect, test } from './fixtures';
import { NAV_TABS, clickButton, clickTab, horizontalOverflow, layoutViolations, undefinedForgeElements } from './helpers';

test.describe('extension service worker', () => {
  test('registers the purge alarm and default settings', async ({ worker }) => {
    // onInstalled sets these asynchronously after the worker starts, so poll (slower on CI).
    await expect.poll(() => worker.evaluate(async () => (await chrome.alarms.getAll()).map((a) => a.name))).toContain('purgeOldLogs');
    await expect
      .poll(() => worker.evaluate(() => chrome.storage.sync.get(null)))
      .toMatchObject({ retentionDays: 7, denylist: [] });
  });
});

test.describe('extension icons (#19)', () => {
  for (const size of [16, 32, 48, 128]) {
    test(`serves a real ${size}px PNG declared in the manifest`, async ({ worker }) => {
      const result = await worker.evaluate(async (n) => {
        const declared = chrome.runtime.getManifest().icons?.[n as 16];
        if (!declared) return { declared: null };
        const res = await fetch(chrome.runtime.getURL(declared));
        const bitmap = await createImageBitmap(await res.blob());
        return { declared, ok: res.ok, type: res.headers.get('content-type'), width: bitmap.width, height: bitmap.height };
      }, size);
      expect(result).toMatchObject({ declared: `assets/icon-${size}.png`, ok: true, type: 'image/png', width: size, height: size });
    });

    // #67: the icon is the original nacho-chip artwork, whose chip body is yellow (the old placeholder was a dark square)
    test(`shows the yellow nacho chip in the ${size}px icon`, async ({ worker }) => {
      const [r, g, b] = await worker.evaluate(async (n) => {
        const bitmap = await createImageBitmap(await (await fetch(chrome.runtime.getURL(`assets/icon-${n}.png`))).blob());
        const canvas = new OffscreenCanvas(n, n);
        const ctx = canvas.getContext('2d')!;
        ctx.drawImage(bitmap, 0, 0);
        // a patch inside the chip's body (left of centre, lower half)
        const px = Math.max(1, Math.round(n * 0.08));
        const d = ctx.getImageData(Math.round(n * 0.3), Math.round(n * 0.62), px, px).data;
        let sr = 0, sg = 0, sb = 0;
        for (let i = 0; i < d.length; i += 4) { sr += d[i]; sg += d[i + 1]; sb += d[i + 2]; }
        const count = d.length / 4;
        return [sr / count, sg / count, sb / count];
      }, size);
      expect(r).toBeGreaterThan(200);
      expect(g).toBeGreaterThan(150);
      expect(b).toBeLessThan(140);
    });
  }
});

test.describe('popup (800px)', () => {
  test('shows the empty state, not Loading..., when no Socrata site is open (#41)', async ({ openPopup }) => {
    const page = await openPopup(800);
    await expect(page.locator('body')).not.toContainText('Loading...');
    await expect(page.locator('body')).toContainText(/No Socrata site detected/);
  });

  for (const name of NAV_TABS) {
    test(`renders the ${name} tab without horizontal overflow or undefined Forge elements`, async ({ openPopup }) => {
      const page = await openPopup(800);
      await clickTab(page, name);
      // expand every collapsible (Tools cards, Cases groups)
      await page.evaluate(() => document.querySelectorAll('button[aria-expanded="false"]').forEach((b) => (b as HTMLElement).click()));
      await page.waitForTimeout(300);
      expect(await page.evaluate(() => document.body.innerText.trim().length)).toBeGreaterThan(20);
      expect(await horizontalOverflow(page)).toEqual([]);
      expect(await undefinedForgeElements(page)).toEqual([]);
    });
  }

  for (const label of ['Settings', 'Roadmap']) {
    test(`renders ${label} without horizontal overflow`, async ({ openPopup }) => {
      const page = await openPopup(800);
      await clickButton(page, label);
      await page.waitForTimeout(500);
      expect(await horizontalOverflow(page)).toEqual([]);
    });
  }

  test('gives every Forge button exactly one tab stop and no nested interactive control (#75)', async ({ openPopup }) => {
    const page = await openPopup(800);
    await clickTab(page, 'requests');
    const res = await page.evaluate(() => {
      const hosts = [...document.querySelectorAll('forge-button, forge-icon-button')] as HTMLElement[];
      return {
        count: hosts.length,
        nested: hosts.filter((h) => h.querySelector('button, a[href], input, select, textarea')).length,
        // enabled hosts must be focusable once (the host itself)
        unfocusable: hosts.filter((h) => !h.hasAttribute('disabled') && h.tabIndex !== 0).length,
      };
    });
    expect(res.count).toBeGreaterThan(0);
    expect(res.nested).toBe(0);
    expect(res.unfocusable).toBe(0);
  });

  test('shows seeded case data on the Dashboard', async ({ openPopup }) => {
    const page = await openPopup(800);
    await clickTab(page, 'dashboard');
    await expect(page.locator('body')).toContainText(/Open Cases/);
  });
});

test.describe('capture settings persist in real extension storage (#11)', () => {
  test('saves retention days and the ignored-hostname list to chrome.storage.sync', async ({ openPopup, worker }) => {
    const page = await openPopup(800);
    try {
      await clickButton(page, 'Settings');
      const inputFor = async (label: string) => {
        const id = await page.locator('label', { hasText: new RegExp(`^\\s*${label.replace(/[()]/g, '\\$&')}\\s*$`) }).getAttribute('for');
        return page.locator(`[id="${id}"]`);
      };

      const retention = await inputFor('Log retention (days)');
      await retention.fill('14');
      await page.keyboard.press('Tab');

      const hostField = await inputFor('Hostname to ignore');
      await hostField.fill('https://Noisy.Example.GOV/api/x');
      await page.keyboard.press('Enter');

      await expect
        .poll(() => worker.evaluate(() => chrome.storage.sync.get(['retentionDays', 'denylist'])))
        .toEqual({ retentionDays: 14, denylist: ['noisy.example.gov'] });
    } finally {
      await worker.evaluate(() => chrome.storage.sync.set({ retentionDays: 7, denylist: [] }));
    }
  });
});

test.describe('log export in the real extension (#12)', () => {
  test('exports stored logs as importable JSON without cookie values', async ({ openPopup }) => {
    const page = await openPopup(800);
    await clickTab(page, 'requests');
    // capture the Blob the page hands to the download link (headless Chrome won't save files)
    await page.evaluate(() => {
      const w = window as unknown as { __blobs: Blob[] };
      w.__blobs = [];
      const original = URL.createObjectURL.bind(URL);
      URL.createObjectURL = (b: Blob | MediaSource) => {
        w.__blobs.push(b as Blob);
        return original(b);
      };
    });
    await page.evaluate(() => (document.querySelector('[aria-label="Export logs"]') as HTMLElement).click());
    await page.waitForFunction(() => [...document.querySelectorAll<HTMLElement>('button, forge-button, forge-icon-button')].some((b) => b.textContent?.trim() === 'Export'));
    await page.evaluate(() => {
      [...document.querySelectorAll<HTMLElement>('button, forge-button, forge-icon-button')].find((b) => b.textContent?.trim() === 'Export')!.click();
    });
    await page.waitForFunction(() => (window as unknown as { __blobs: Blob[] }).__blobs.length > 0);
    const text = await page.evaluate(() => (window as unknown as { __blobs: Blob[] }).__blobs[0].text());
    const data = JSON.parse(text);
    expect(Object.keys(data)).toContain('logs:demo.data.socrata.com');
    expect(data['logs:demo.data.socrata.com'][0]).toMatchObject({ requestId: 'r1', sessionCookie: null, csrfToken: null });
  });
});

test.describe('request capture and toolbar badge against a real server (#13, #24)', () => {
  let server: http.Server;
  let origin: string;
  const host = '127.0.0.1';

  test.beforeAll(async () => {
    server = http.createServer((req, res) => {
      const send = (status: number, requestId?: string) => {
        res.writeHead(status, { 'content-type': 'application/json', ...(requestId ? { 'X-Socrata-RequestId': requestId } : {}) });
        res.end('{}');
      };
      if (req.url === '/page') {
        res.writeHead(200, { 'content-type': 'text/html' });
        res.end('<!doctype html><title>demo portal</title><p>demo portal</p>');
      } else if (req.url === '/api/views/abcd-1234/rows.json') send(500, 'boom-1');
      else if (req.url === '/api/v3/views/abcd-1234/query.json') send(200, 'ok-1');
      else if (req.url === '/probe') send(200, 'probe-1');
      else if (req.url === '/api/noheader') send(500);
      else send(404);
    });
    await new Promise<void>((resolve) => server.listen(0, host, resolve));
    origin = `http://${host}:${(server.address() as AddressInfo).port}`;
  });
  test.afterAll(() => new Promise<void>((resolve) => {
    server.close(() => resolve());
    server.closeAllConnections(); // the browser keeps connections alive, which would hang close()
  }));

  test('captures only same-host responses that carry X-Socrata-RequestId, labels them, and badges unseen errors', async ({ extContext, worker, openPopup }) => {
    type Log = { requestId: string };
    const storedLogs = (): Promise<Log[]> => worker.evaluate((h) => chrome.storage.local.get(`logs:${h}`).then((r) => r[`logs:${h}`] ?? []), host);
    const badge = async () => {
      const tabId = await worker.evaluate(async (o) => (await chrome.tabs.query({})).find((t) => t.url?.startsWith(o))?.id, origin);
      return worker.evaluate((id) => chrome.action.getBadgeText({ tabId: id as number }), tabId);
    };

    const tab = await extContext.newPage();
    try {
      await tab.goto(`${origin}/page`);
      // wait until the service worker knows this tab's host (capture needs it)
      await expect
        .poll(async () => {
          await tab.evaluate(() => fetch('/probe'));
          return (await storedLogs()).some((l) => l.requestId === 'probe-1');
        })
        .toBe(true);

      await tab.evaluate(async () => {
        await fetch('/api/views/abcd-1234/rows.json');
        await fetch('/api/v3/views/abcd-1234/query.json', { method: 'POST' });
        await fetch('/api/noheader');
      });
      await expect.poll(async () => (await storedLogs()).length).toBeGreaterThanOrEqual(3);
      const logs = await storedLogs();
      // the probe may be captured more than once while we wait for the worker to learn the tab's host
      expect([...new Set(logs.map((l) => l.requestId))].sort()).toEqual(['boom-1', 'ok-1', 'probe-1']); // /api/noheader has no header: not captured
      expect(logs.find((l) => l.requestId === 'boom-1')).toMatchObject({
        status: 500, method: 'GET', domain: host, errorCategory: 'server', apiVersion: 'v2.0', resourceType: 'data', operation: 'read', format: 'json',
      });
      expect(logs.find((l) => l.requestId === 'ok-1')).toMatchObject({ status: 200, method: 'POST', apiVersion: 'v3', resourceType: 'query', operation: 'query', errorCategory: null });

      // one unseen error (the 500) -> badge "1"
      await expect.poll(badge).toBe('1');

      // opening the popup shows the host's logs and marks them seen -> badge clears
      const page = await openPopup(800);
      await expect(page.locator('body')).toContainText('boom-1');
      await expect(page.locator('body')).toContainText('Monitoring:');
      await expect.poll(badge).toBe('');

      // the Graph sub-tab lazy-loads its Recharts chunk; with one host it shows the empty comparison state
      await page.evaluate(() => {
        const graph = [...document.querySelectorAll('forge-tab')].find((t) => t.textContent?.trim().startsWith('Graph'));
        (graph as HTMLElement).click();
      });
      await expect(page.locator('body')).toContainText(/Average Request Duration|No duration data/i);
    } finally {
      await tab.close();
      await worker.evaluate((h) => chrome.storage.local.remove([`logs:${h}`, `lastSeen:${h}`]), host);
    }
  });
});

test.describe('Import JSON in the real extension (#66, #28)', () => {
  const importFile = async (openPopup: (w: number) => Promise<import('@playwright/test').Page>, contents: string) => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'nacho-import-')), 'logs.json');
    fs.writeFileSync(file, contents);
    const page = await openPopup(800);
    const dialogs: string[] = [];
    page.on('dialog', (d) => {
      dialogs.push(d.message());
      void d.accept();
    });
    // #101: a successful import calls window.location.reload(). Ending the test while that
    // navigation is in flight aborts the popup.html request, which failOnPageIssues reports.
    // Wait for the reloaded page to finish loading before the test (and fixture teardown) ends.
    const reloaded = page.waitForEvent('load', { timeout: 10_000 }).catch(() => null);
    try {
      await page.locator('#sidebar-import-file').setInputFiles(file);
      await expect.poll(() => dialogs.length).toBeGreaterThan(0);
      if (dialogs[0].startsWith('Imported')) {
        await reloaded;
        await page.locator('forge-tab-bar').first().waitFor();
      }
    } finally {
      fs.rmSync(path.dirname(file), { recursive: true, force: true });
    }
    return dialogs;
  };

  test.afterEach(({ worker }) => worker.evaluate(() => chrome.storage.local.remove(['logs:legacy.example.gov', 'logs:fresh.example.gov'])));

  test('imports a file in the original extension export format (a plain array of rows)', async ({ openPopup, worker }) => {
    // exactly the row shape ../nacho-request writes, incl. a third-party row it also logged
    const rows = [
      { url: 'https://legacy.example.gov/api/views/abcd-1234/rows.csv', method: 'GET', status: 404, ts: 1760000000000, requestId: 'old-1', domain: 'legacy.example.gov', duration: 321, sessionCookie: 'SESS' },
      { url: 'https://cdn.thirdparty.com/lib.js', method: 'GET', status: 200, ts: 1760000000001, requestId: null, domain: 'legacy.example.gov', duration: 5, isThirdParty: true },
    ];
    expect(await importFile(openPopup, JSON.stringify(rows))).toEqual(['Imported 1 log collections successfully!']);
    const saved = await worker.evaluate(() => chrome.storage.local.get('logs:legacy.example.gov').then((r) => r['logs:legacy.example.gov']));
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ requestId: 'old-1', status: 404, sessionCookie: 'SESS', csrfToken: null, apiVersion: 'v2.0', resourceType: 'data', operation: 'read', format: 'csv', errorCategory: 'client' });
  });

  test("imports this app's own export format", async ({ openPopup, worker }) => {
    const entry = { url: 'https://fresh.example.gov/api/views/abcd-1234', method: 'GET', status: 500, ts: 1, requestId: 'new-1', domain: 'fresh.example.gov', duration: 1, sessionCookie: null, csrfToken: null, apiVersion: 'v2.0', resourceType: 'view', operation: 'read', format: 'json', errorCategory: 'server' };
    expect(await importFile(openPopup, JSON.stringify({ 'logs:fresh.example.gov': [entry] }))).toEqual(['Imported 1 log collections successfully!']);
    expect(await worker.evaluate(() => chrome.storage.local.get('logs:fresh.example.gov').then((r) => r['logs:fresh.example.gov']))).toEqual([entry]);
  });

  test('refuses a file with no request logs instead of claiming success', async ({ openPopup }) => {
    const dialogs = await importFile(openPopup, JSON.stringify({ theme: 'dark' }));
    expect(dialogs[0]).toMatch(/^Error importing data: No request logs found/);
  });
});

test.describe('full-tab layout (1400px)', () => {
  test('shows the labelled sidebar and no horizontal overflow on every tab', async ({ openPopup }) => {
    const page = await openPopup(1400);
    await expect(page.locator('body')).toContainText(/General/i);
    for (const name of NAV_TABS) {
      await clickTab(page, name);
      expect(await horizontalOverflow(page), name).toEqual([]);
    }
  });
});

test.describe('compact sidebar (#114)', () => {
  test('fits the 600px popup without a vertical scrollbar', async ({ openPopup }) => {
    const page = await openPopup(800);
    await page.setViewportSize({ width: 800, height: 600 });
    const m = await page.locator('nav').first().evaluate((n) => ({ scroll: n.scrollHeight, client: n.clientHeight }));
    expect(m.scroll, JSON.stringify(m)).toBeLessThanOrEqual(m.client);
  });
});

test.describe('layout sweep (#83)', () => {
  for (const width of [800, 1400]) {
    for (const view of [...NAV_TABS, 'Settings', 'Roadmap']) {
      test(`${view} at ${width}px has no layout violations`, async ({ openPopup }) => {
        const page = await openPopup(width);
        if (view === 'Settings' || view === 'Roadmap') await clickButton(page, view);
        else await clickTab(page, view);
        await page.evaluate(() => document.querySelectorAll('button[aria-expanded="false"]').forEach((b) => (b as HTMLElement).click()));
        await page.waitForTimeout(500);
        expect(await layoutViolations(page)).toEqual([]);
        expect(await undefinedForgeElements(page)).toEqual([]);
      });
    }
  }
});
