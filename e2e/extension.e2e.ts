import fs from 'fs';
import os from 'os';
import path from 'path';
import http from 'http';
import type { AddressInfo } from 'net';
import type { Browser, ElementHandle, Page, WebWorker } from 'puppeteer-core';
import { eventually, launchExtension, trackIssues, Issues } from './browser';

const NAV_TABS = ['dashboard', 'requests', 'api', 'tools', 'cases', 'calendar', 'automate'] as const;
const day = 86_400_000;

let browser: Browser;
let worker: WebWorker;
let extensionId: string;

const popupUrl = () => `chrome-extension://${extensionId}/popup.html`;

async function openPopup(width: number): Promise<{ page: Page; issues: Issues }> {
  const page = await browser.newPage();
  const issues = trackIssues(page);
  await page.setViewport({ width, height: 700 });
  await page.goto(popupUrl());
  await page.waitForSelector('forge-tab-bar');
  return { page, issues };
}

const clickTab = async (page: Page, name: string) => {
  await page.evaluate((n) => (document.querySelector(`forge-tab[name=${n}]`) as HTMLElement).click(), name);
  await new Promise((r) => setTimeout(r, 500));
};

/** Elements that scroll horizontally although they should fit (the 800px-popup overflow bugs #39/#40). */
const horizontalOverflow = (page: Page) =>
  page.evaluate(() => {
    const out: string[] = [];
    const root = document.documentElement;
    if (root.scrollWidth > root.clientWidth) out.push(`document ${root.scrollWidth}>${root.clientWidth}`);
    document.querySelectorAll('body *').forEach((el) => {
      const cs = getComputedStyle(el);
      if (/(auto|scroll)/.test(cs.overflowX) && el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1) {
        out.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 50)} ${el.scrollWidth}>${el.clientWidth}`);
      }
    });
    return out;
  });

const undefinedForgeElements = (page: Page) =>
  page.evaluate(() =>
    [...new Set([...document.querySelectorAll('*')].map((e) => e.tagName.toLowerCase()))].filter(
      (t) => t.startsWith('forge-') && !customElements.get(t)
    )
  );

beforeAll(async () => {
  ({ browser, id: extensionId, worker } = await launchExtension());
  const now = Date.now();
  await worker.evaluate(
    async (t, d) => {
      await chrome.storage.local.set({
        'logs:demo.data.socrata.com': [
          { url: 'https://demo.data.socrata.com/api/views/abcd-1002/rows.json', method: 'GET', status: 404, ts: t, requestId: 'r1', domain: 'demo.data.socrata.com', duration: 194, sessionCookie: null, csrfToken: null, apiVersion: 'v2.1', resourceType: 'view', operation: 'read', format: 'json', errorCategory: 'client' },
        ],
        socrataCaseList: [1, 2, 3].map((i) => ({
          caseId: `c${i}`, caseNumber: `CAS-${i}`, title: `Case ${i}`, status: ['Active', 'Pending', 'Resolved'][i - 1], priority: 'Normal',
          assignee: 'Alex Demo', customer: 'City of Demo', product: 'D&I', createdDate: new Date(t - i * d).toISOString(), createdTimestamp: t - i * d,
          modifiedDate: new Date(t - i * d).toISOString(), modifiedTimestamp: t - i * d, url: '#', lastScraped: t,
        })),
        zendeskTicketList: [
          { ticketId: '1', subject: 'Ticket 1', status: 'open', requester: 'Pat', organization: 'Org', assignee: 'Alex Demo', requested: new Date(t).toISOString(), requestedTimestamp: t, url: '#', lastScraped: t },
        ],
      });
    },
    now,
    day
  );
});

afterAll(async () => {
  await browser?.close();
});

describe('extension service worker', () => {
  it('registers the purge alarm and default settings', async () => {
    // onInstalled sets these asynchronously after the worker starts, so wait for them (slower on CI).
    const alarms = await eventually(
      () => worker.evaluate(async () => (await chrome.alarms.getAll()).map((a) => a.name)),
      (names) => names.includes('purgeOldLogs')
    );
    expect(alarms).toContain('purgeOldLogs');
    const sync = await eventually(
      () => worker.evaluate(() => chrome.storage.sync.get(null)),
      (s) => s.retentionDays !== undefined && Array.isArray(s.denylist)
    );
    expect(sync).toMatchObject({ retentionDays: 7, denylist: [] });
  });
});

describe('extension icons (#19)', () => {
  it.each([16, 32, 48, 128])('serves a real %ipx PNG declared in the manifest', async (size) => {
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
  it.each([16, 32, 48, 128])('shows the yellow nacho chip in the %ipx icon', async (size) => {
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
});

describe('popup (800px)', () => {
  let page: Page;
  let issues: Issues;

  beforeAll(async () => {
    ({ page, issues } = await openPopup(800));
  });
  afterAll(async () => {
    await page?.close();
  });

  it('shows the empty state, not Loading..., when no Socrata site is open (#41)', async () => {
    await page.waitForFunction(() => !document.body.innerText.includes('Loading...'), { timeout: 10000 });
    expect(await page.evaluate(() => document.body.innerText)).toMatch(/No Socrata site detected/);
  });

  it.each(NAV_TABS)('renders the %s tab without horizontal overflow or undefined Forge elements', async (name) => {
    await clickTab(page, name);
    // expand every collapsible (Tools cards, Cases groups)
    await page.evaluate(() => document.querySelectorAll('button[aria-expanded="false"]').forEach((b) => (b as HTMLElement).click()));
    await new Promise((r) => setTimeout(r, 300));
    expect(await page.evaluate(() => document.body.innerText.trim().length)).toBeGreaterThan(20);
    expect(await horizontalOverflow(page)).toEqual([]);
    expect(await undefinedForgeElements(page)).toEqual([]);
  });

  it.each(['Settings', 'Roadmap'])('renders %s without horizontal overflow', async (label) => {
    await page.evaluate((l) => {
      const btn = [...document.querySelectorAll<HTMLElement>('button, forge-button, forge-icon-button')].find((b) => (b.getAttribute('aria-label') || b.textContent || '').trim() === l);
      (btn as HTMLElement).click();
    }, label);
    await new Promise((r) => setTimeout(r, 500));
    expect(await horizontalOverflow(page)).toEqual([]);
  });

  it('gives every Forge button exactly one tab stop and no nested interactive control (#75)', async () => {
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

  it('shows seeded case data on the Dashboard', async () => {
    await clickTab(page, 'dashboard');
    expect(await page.evaluate(() => document.body.innerText)).toMatch(/Open Cases/);
  });

  it('logged no console errors, exceptions, CSP violations or failed requests', () => {
    expect(issues.list).toEqual([]);
  });
});

describe('capture settings persist in real extension storage (#11)', () => {
  it('saves retention days and the ignored-hostname list to chrome.storage.sync', async () => {
    const { page, issues } = await openPopup(800);
    try {
      await page.evaluate(() => {
        const btn = [...document.querySelectorAll<HTMLElement>('button, forge-button, forge-icon-button')].find((b) => b.getAttribute('aria-label') === 'Settings');
        (btn as HTMLElement).click();
      });
      const inputFor = (label: string) =>
        page.evaluateHandle((l): HTMLElement | null => {
          const lab = [...document.querySelectorAll('label')].find((x) => x.textContent?.trim() === l);
          return lab ? document.getElementById(lab.getAttribute('for') || '') : null;
        }, label);

      const retention = (await inputFor('Log retention (days)')).asElement() as ElementHandle<HTMLElement>;
      await retention.click({ clickCount: 3 });
      await retention.type('14');
      await page.keyboard.press('Tab');

      const hostField = (await inputFor('Hostname to ignore')).asElement() as ElementHandle<HTMLElement>;
      await hostField.type('https://Noisy.Example.GOV/api/x');
      await page.keyboard.press('Enter');

      const saved = await eventually(
        () => worker.evaluate(() => chrome.storage.sync.get(['retentionDays', 'denylist'])),
        (v) => v.retentionDays === 14 && Array.isArray(v.denylist) && v.denylist.includes('noisy.example.gov')
      );
      expect(saved).toEqual({ retentionDays: 14, denylist: ['noisy.example.gov'] });
      expect(issues.list).toEqual([]);
    } finally {
      await page.close();
      await worker.evaluate(() => chrome.storage.sync.set({ retentionDays: 7, denylist: [] }));
    }
  });
});

describe('log export in the real extension (#12)', () => {
  it('exports stored logs as importable JSON without cookie values', async () => {
    const { page, issues } = await openPopup(800);
    try {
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
      expect(issues.list).toEqual([]);
    } finally {
      await page.close();
    }
  });
});

describe('request capture and toolbar badge against a real server (#13, #24)', () => {
  let server: http.Server;
  let origin: string;
  let host: string;

  beforeAll(async () => {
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
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as AddressInfo;
    host = '127.0.0.1';
    origin = `http://${host}:${port}`;
  });
  afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

  const storedLogs = () => worker.evaluate((h) => chrome.storage.local.get(`logs:${h}`).then((r) => r[`logs:${h}`] ?? []), host);
  const badgeFor = async () => {
    const tabId = await worker.evaluate(async (o) => (await chrome.tabs.query({})).find((t) => t.url?.startsWith(o))?.id, origin);
    return worker.evaluate((id) => chrome.action.getBadgeText({ tabId: id as number }), tabId);
  };

  it('captures only same-host responses that carry X-Socrata-RequestId, labels them, and badges unseen errors', async () => {
    const tab = await browser.newPage();
    try {
      await tab.goto(`${origin}/page`);
      // wait until the service worker knows this tab's host (capture needs it)
      await eventually(
        async () => {
          await tab.evaluate(() => fetch('/probe'));
          return storedLogs();
        },
        (logs) => logs.some((l: { requestId: string }) => l.requestId === 'probe-1')
      );

      await tab.evaluate(async () => {
        await fetch('/api/views/abcd-1234/rows.json');
        await fetch('/api/v3/views/abcd-1234/query.json', { method: 'POST' });
        await fetch('/api/noheader');
      });
      const logs = await eventually(storedLogs, (l) => l.length >= 3);
      // the probe may be captured more than once while we wait for the worker to learn the tab's host
      const ids = [...new Set(logs.map((l: { requestId: string }) => l.requestId))].sort();
      expect(ids).toEqual(['boom-1', 'ok-1', 'probe-1']); // /api/noheader has no header: not captured
      expect(logs.find((l: { requestId: string }) => l.requestId === 'boom-1')).toMatchObject({
        status: 500, method: 'GET', domain: host, errorCategory: 'server', apiVersion: 'v2.0', resourceType: 'data', operation: 'read', format: 'json',
      });
      expect(logs.find((l: { requestId: string }) => l.requestId === 'ok-1')).toMatchObject({ status: 200, method: 'POST', apiVersion: 'v3', resourceType: 'query', operation: 'query', errorCategory: null });

      // one unseen error (the 500) -> badge "1"
      expect(await eventually(badgeFor, (t) => t === '1')).toBe('1');

      // opening the popup shows the host's logs and marks them seen -> badge clears
      const { page, issues } = await openPopup(800);
      try {
        await page.waitForFunction(() => document.body.innerText.includes('boom-1'), { timeout: 10000 });
        expect(await page.evaluate(() => document.body.innerText)).toContain('Monitoring:');
        expect(await eventually(badgeFor, (t) => t === '')).toBe('');

        // the Graph sub-tab lazy-loads its Recharts chunk; with one host it shows the empty comparison state
        await page.evaluate(() => {
          const graph = [...document.querySelectorAll('forge-tab')].find((t) => t.textContent?.trim().startsWith('Graph'));
          (graph as HTMLElement).click();
        });
        await page.waitForFunction(() => /Average Request Duration|No duration data/i.test(document.body.innerText), { timeout: 10000 });
        expect(issues.list).toEqual([]);
      } finally {
        await page.close();
      }
    } finally {
      await tab.close();
      await worker.evaluate((h) => chrome.storage.local.remove([`logs:${h}`, `lastSeen:${h}`]), host);
    }
  });
});

describe('Import JSON in the real extension (#66, #28)', () => {
  const importFile = async (contents: string) => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'nacho-import-')), 'logs.json');
    fs.writeFileSync(file, contents);
    const { page } = await openPopup(800);
    const dialogs: string[] = [];
    page.on('dialog', (d) => {
      dialogs.push(d.message());
      void d.accept();
    });
    try {
      await ((await page.$('#sidebar-import-file')) as ElementHandle<HTMLInputElement>).uploadFile(file);
      await eventually(async () => dialogs.length, (n) => n > 0);
    } finally {
      await page.close();
      fs.rmSync(path.dirname(file), { recursive: true, force: true });
    }
    return dialogs;
  };
  const storedFor = (host: string) => worker.evaluate((h) => chrome.storage.local.get(`logs:${h}`).then((r) => r[`logs:${h}`]), host);
  afterEach(() => worker.evaluate(() => chrome.storage.local.remove(['logs:legacy.example.gov', 'logs:fresh.example.gov'])));

  it('imports a file in the original extension export format (a plain array of rows)', async () => {
    // exactly the row shape ../nacho-request writes, incl. a third-party row it also logged
    const rows = [
      { url: 'https://legacy.example.gov/api/views/abcd-1234/rows.csv', method: 'GET', status: 404, ts: 1760000000000, requestId: 'old-1', domain: 'legacy.example.gov', duration: 321, sessionCookie: 'SESS' },
      { url: 'https://cdn.thirdparty.com/lib.js', method: 'GET', status: 200, ts: 1760000000001, requestId: null, domain: 'legacy.example.gov', duration: 5, isThirdParty: true },
    ];
    const dialogs = await importFile(JSON.stringify(rows));
    expect(dialogs).toEqual(['Imported 1 log collections successfully!']);
    const saved = await storedFor('legacy.example.gov');
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ requestId: 'old-1', status: 404, sessionCookie: 'SESS', csrfToken: null, apiVersion: 'v2.0', resourceType: 'data', operation: 'read', format: 'csv', errorCategory: 'client' });
  });

  it('imports this app\'s own export format', async () => {
    const entry = { url: 'https://fresh.example.gov/api/views/abcd-1234', method: 'GET', status: 500, ts: 1, requestId: 'new-1', domain: 'fresh.example.gov', duration: 1, sessionCookie: null, csrfToken: null, apiVersion: 'v2.0', resourceType: 'view', operation: 'read', format: 'json', errorCategory: 'server' };
    const dialogs = await importFile(JSON.stringify({ 'logs:fresh.example.gov': [entry] }));
    expect(dialogs).toEqual(['Imported 1 log collections successfully!']);
    expect(await storedFor('fresh.example.gov')).toEqual([entry]);
  });

  it('refuses a file with no request logs instead of claiming success', async () => {
    const dialogs = await importFile(JSON.stringify({ theme: 'dark' }));
    expect(dialogs[0]).toMatch(/^Error importing data: No request logs found/);
  });
});

describe('full-tab layout (1400px)', () => {
  it('shows the labelled sidebar and no horizontal overflow on every tab', async () => {
    const { page, issues } = await openPopup(1400);
    try {
      expect(await page.evaluate(() => document.body.innerText)).toMatch(/General/i);
      for (const name of NAV_TABS) {
        await clickTab(page, name);
        expect(await horizontalOverflow(page)).toEqual([]);
      }
      expect(issues.list).toEqual([]);
    } finally {
      await page.close();
    }
  });
});
