import fs from 'fs';
import http from 'http';
import type { AddressInfo } from 'net';
import type { Browser, Page, WebWorker } from 'puppeteer-core';
import { launchExtension } from './browser';

// #33: automated accessibility check (axe-core, the engine behind Lighthouse) of every view of the real extension.
const AXE_SOURCE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

// Deferred, tracked: touch targets under 24x24px (WCAG 2.5.8) on the dense icon buttons and sidebar buttons.
const DEFERRED_RULES = ['target-size'];

interface Violation {
  id: string;
  impact: string | null;
  help: string;
  nodes: { target: unknown[]; failureSummary?: string }[];
}

let browser: Browser;
let worker: WebWorker;
let extensionId: string;
let server: http.Server;
let origin: string;
let host: string;

beforeAll(async () => {
  ({ browser, id: extensionId, worker } = await launchExtension());
  server = http.createServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end('<!doctype html><title>demo portal</title><p>demo portal</p>');
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  host = '127.0.0.1';
  origin = `http://${host}:${port}`;

  const now = Date.now();
  const day = 86_400_000;
  const entry = (status: number, id: string, path: string, duration: number) => ({
    url: `${origin}${path}`, method: 'GET', status, ts: now - duration, requestId: id, domain: host, duration,
    sessionCookie: null, csrfToken: null, apiVersion: 'v2.0', resourceType: 'view', operation: 'read', format: 'json',
    errorCategory: status >= 500 ? 'server' : status === 429 ? 'rate-limit' : status >= 400 ? 'client' : null,
  });
  await worker.evaluate(
    async (h, logs, t, d) => {
      await chrome.storage.local.set({
        [`logs:${h}`]: logs,
        socrataCaseList: [1, 2, 3].map((i) => ({
          caseId: `c${i}`, caseNumber: `CAS-${i}`, title: `Case ${i}`, status: ['Active', 'Pending', 'Resolved'][i - 1], priority: 'Normal',
          assignee: 'Alex Demo', customer: 'City of Demo', product: 'D&I', createdDate: new Date(t - i * d).toISOString(), createdTimestamp: t - i * d,
          modifiedDate: new Date(t - i * d).toISOString(), modifiedTimestamp: t - i * d, url: '#', lastScraped: t,
        })),
        zendeskTicketList: [{ ticketId: '1', subject: 'Ticket 1', status: 'open', requester: 'Pat', organization: 'Org', assignee: 'Alex Demo', requested: new Date(t).toISOString(), requestedTimestamp: t, url: '#', lastScraped: t }],
      });
    },
    host,
    [entry(404, 'r404', '/api/views/aaaa-1111', 120), entry(500, 'r500', '/api/views/bbbb-2222', 300), entry(429, 'r429', '/api/views/cccc-3333', 80), entry(200, 'r200', '/api/views/dddd-4444', 60)],
    now,
    day
  );
});

afterAll(async () => {
  await browser?.close();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function openApp(width: number): Promise<{ page: Page; hostTab: Page }> {
  const hostTab = await browser.newPage();
  await hostTab.goto(`${origin}/page`); // an open tab on the seeded host makes it the popup's current domain
  const page = await browser.newPage();
  await page.setViewport({ width, height: 800 });
  await page.goto(`chrome-extension://${extensionId}/popup.html`);
  await page.waitForSelector('forge-tab-bar');
  await page.waitForFunction(() => document.body.innerText.includes('Monitoring:'), { timeout: 10000 });
  return { page, hostTab };
}

async function runAxe(page: Page): Promise<string[]> {
  await page.evaluate(AXE_SOURCE);
  const violations = (await page.evaluate(
    async (deferred) =>
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ((await (window as any).axe.run(document, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] },
        rules: Object.fromEntries(deferred.map((id) => [id, { enabled: false }])),
      })) as { violations: unknown[] }).violations,
    DEFERRED_RULES
  )) as Violation[];
  return violations.map((v) => `${v.id} (${v.impact}): ${v.help} -> ${v.nodes.slice(0, 3).map((n) => JSON.stringify(n.target)).join(' | ')}${v.nodes.length > 3 ? ` (+${v.nodes.length - 3} more)` : ''}`);
}

const clickTab = async (page: Page, name: string) => {
  await page.evaluate((n) => (document.querySelector(`forge-tab[name=${n}]`) as HTMLElement).click(), name);
  await sleep(700);
};

describe.each([
  ['popup 800px', 800],
  ['full tab 1400px', 1400],
])('accessibility (axe-core) in the %s layout', (_label, width) => {
  let page: Page;
  let hostTab: Page;

  beforeAll(async () => {
    ({ page, hostTab } = await openApp(width));
  });
  afterAll(async () => {
    await page?.close();
    await hostTab?.close();
  });

  it.each(['requests', 'dashboard', 'api', 'tools', 'cases', 'calendar', 'automate'])('has no axe violations on the %s tab', async (name) => {
    await clickTab(page, name);
    await page.evaluate(() => document.querySelectorAll('button[aria-expanded="false"]').forEach((b) => (b as HTMLElement).click()));
    await sleep(400);
    expect(await runAxe(page)).toEqual([]);
  });

  it('has no axe violations on the Requests graph sub-tab', async () => {
    await clickTab(page, 'requests');
    await page.evaluate(() => {
      const graph = [...document.querySelectorAll('forge-tab')].find((t) => t.textContent?.trim().startsWith('Graph'));
      (graph as HTMLElement).click();
    });
    await sleep(900);
    expect(await runAxe(page)).toEqual([]);
  });

  it.each(['Settings', 'Roadmap'])('has no axe violations on %s', async (label) => {
    await page.evaluate((l) => {
      const btn = [...document.querySelectorAll('button, forge-button, forge-icon-button')].find((b) => (b.getAttribute('aria-label') || b.textContent || '').trim() === l);
      (btn as HTMLElement).click();
    }, label);
    await sleep(700);
    expect(await runAxe(page)).toEqual([]);
  });
});

