import fs from 'fs';
import os from 'os';
import path from 'path';
import { chromium, expect, test as base, type BrowserContext, type Page, type Worker } from '@playwright/test';

export const DIST = path.resolve(__dirname, '../dist');
const DAY = 86_400_000;

/**
 * Known, tracked console noise that must not fail a test. Add an entry only with an open issue number
 * and remove it when that issue is fixed.
 */
const KNOWN_NOISE: { issue: number; pattern: RegExp }[] = [];
const IGNORED_HOSTS = ['status.socrata.com'];

const isExtensionPage = (url: string) => url.startsWith('chrome-extension://');
const isIgnored = (s: string) => IGNORED_HOSTS.some((h) => s.includes(h)) || KNOWN_NOISE.some((k) => k.pattern.test(s));

interface WorkerFixtures {
  extContext: BrowserContext;
  worker: Worker;
  extensionId: string;
}
interface TestFixtures {
  /** Opens popup.html at the given viewport width (800 = popup, 1400 = full tab). Closed after the test. */
  openPopup: (width: number) => Promise<Page>;
  /** Fails the test on any console error/warning, uncaught exception, CSP block or failed request on an extension page. */
  failOnPageIssues: void;
  /** Records a trace per test, attached (and path-reported) only when the test fails. */
  traceOnFailure: void;
}

export const test = base.extend<TestFixtures, WorkerFixtures>({
  extContext: [
    // eslint-disable-next-line no-empty-pattern
    async ({}, use) => {
      if (!fs.existsSync(path.join(DIST, 'manifest.json'))) {
        throw new Error('dist/manifest.json missing. Run `npm run build:ext` first (npm run test:e2e does this).');
      }
      const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nacho-e2e-'));
      // channel 'chromium' = new headless mode, the one that supports extensions
      const extContext = await chromium.launchPersistentContext(userDataDir, {
        channel: 'chromium',
        args: [`--disable-extensions-except=${DIST}`, `--load-extension=${DIST}`],
      });
      await extContext.tracing.start({ screenshots: true, snapshots: true });
      await use(extContext);
      await extContext.close();
      fs.rmSync(userDataDir, { recursive: true, force: true });
    },
    { scope: 'worker' },
  ],

  worker: [
    async ({ extContext }, use) => {
      const worker =
        extContext.serviceWorkers().find((w) => w.url().endsWith('/background.js')) ??
        (await extContext.waitForEvent('serviceworker', { predicate: (w) => w.url().endsWith('/background.js') }));
      const now = Date.now();
      await worker.evaluate(
        async ({ t, d }) => {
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
        { t: now, d: DAY }
      );
      await use(worker);
    },
    { scope: 'worker' },
  ],

  extensionId: [async ({ worker }, use) => use(new URL(worker.url()).host), { scope: 'worker' }],

  openPopup: async ({ extContext, extensionId }, use) => {
    const pages: Page[] = [];
    await use(async (width) => {
      const page = await extContext.newPage();
      pages.push(page);
      await page.setViewportSize({ width, height: 700 });
      await page.goto(`chrome-extension://${extensionId}/popup.html`);
      await page.locator('forge-tab-bar').first().waitFor();
      return page;
    });
    await Promise.all(pages.map((p) => p.close()));
  },

  failOnPageIssues: [
    async ({ extContext }, use) => {
      const issues: string[] = [];
      const onConsole = (m: import('@playwright/test').ConsoleMessage) => {
        const page = m.page();
        if (!page || !isExtensionPage(page.url())) return;
        if (!['error', 'warning'].includes(m.type())) return;
        if (isIgnored(m.location().url ?? '') || isIgnored(m.text())) return;
        issues.push(`console.${m.type()}: ${m.text()}`);
      };
      const onWebError = (e: import('@playwright/test').WebError) => {
        const url = e.page()?.url() ?? '';
        if (isExtensionPage(url) && !isIgnored(e.error().message)) issues.push(`pageerror: ${e.error().message}`);
      };
      const onRequestFailed = (r: import('@playwright/test').Request) => {
        const url = r.frame()?.page()?.url() ?? '';
        if (isExtensionPage(url) && !isIgnored(r.url())) issues.push(`requestfailed: ${r.url()} ${r.failure()?.errorText ?? ''}`);
      };
      extContext.on('console', onConsole);
      extContext.on('weberror', onWebError);
      extContext.on('requestfailed', onRequestFailed);
      await use();
      extContext.off('console', onConsole);
      extContext.off('weberror', onWebError);
      extContext.off('requestfailed', onRequestFailed);
      expect(issues, 'console errors, exceptions, CSP violations or failed requests').toEqual([]);
    },
    { auto: true },
  ],

  traceOnFailure: [
    async ({ extContext }, use, testInfo) => {
      await extContext.tracing.startChunk();
      await use();
      if (testInfo.status !== testInfo.expectedStatus) {
        const tracePath = testInfo.outputPath('trace.zip');
        await extContext.tracing.stopChunk({ path: tracePath });
        await testInfo.attach('trace', { path: tracePath, contentType: 'application/zip' });
      } else {
        await extContext.tracing.stopChunk();
      }
    },
    { auto: true },
  ],
});

export { expect };
