import fs from 'fs';
import path from 'path';
import puppeteer, { Browser, Page, WebWorker } from 'puppeteer-core';

export const DIST = path.resolve(__dirname, '../dist');

const CANDIDATES = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
];

export function findChrome(): string {
  const found = CANDIDATES.find((p) => p && fs.existsSync(p));
  if (!found) throw new Error('Chrome not found. Install Google Chrome or set CHROME_PATH.');
  return found;
}

export interface LoadedExtension {
  browser: Browser;
  id: string;
  worker: WebWorker;
}

/** Launches Chrome with the built extension in dist/ and waits for its service worker. */
export async function launchExtension(): Promise<LoadedExtension> {
  if (!fs.existsSync(path.join(DIST, 'manifest.json'))) {
    throw new Error('dist/manifest.json missing. Run `npm run build:ext` first (npm run test:e2e does this).');
  }
  const browser = await puppeteer.launch({
    executablePath: findChrome(),
    headless: true,
    pipe: true,
    enableExtensions: [DIST],
    // GitHub's Ubuntu runners block unprivileged user namespaces, which Chrome's sandbox needs.
    args: process.env.CI ? ['--no-sandbox'] : [],
  });
  const target = await browser.waitForTarget(
    (t) => t.type() === 'service_worker' && t.url().startsWith('chrome-extension://') && t.url().endsWith('/background.js'),
    { timeout: 30000 }
  );
  const worker = (await target.worker())!;
  return { browser, id: new URL(target.url()).host, worker };
}

export interface Issues {
  list: string[];
}

/**
 * Known, tracked console noise that must not fail the smoke test. Remove an entry when its issue is fixed.
 * #45: Recharts logs a zero-size warning on each Dashboard mount.
 */
const KNOWN_WARNINGS: RegExp[] = [/The width\(0\) and height\(0\) of chart should be greater than 0/];

/** Records console errors/warnings, uncaught exceptions and failed requests (CSP blocks included). */
export function trackIssues(page: Page, ignoreHosts: string[] = ['status.socrata.com']): Issues {
  const issues: Issues = { list: [] };
  const ignored = (url: string) => ignoreHosts.some((h) => url.includes(h));
  page.on('console', (m) => {
    if (
      ['error', 'warn'].includes(m.type()) &&
      !ignored(m.location().url ?? '') &&
      !ignored(m.text()) &&
      !KNOWN_WARNINGS.some((re) => re.test(m.text()))
    ) {
      issues.list.push(`console.${m.type()}: ${m.text()}`);
    }
  });
  page.on('pageerror', (e) => issues.list.push(`pageerror: ${e instanceof Error ? e.message : String(e)}`));
  page.on('requestfailed', (r) => {
    if (!ignored(r.url())) issues.list.push(`requestfailed: ${r.url()} ${r.failure()?.errorText ?? ''}`);
  });
  return issues;
}

/** Polls until `read` returns a value `ok` accepts (the service worker finishes onInstalled asynchronously). */
export async function eventually<T>(read: () => Promise<T>, ok: (v: T) => boolean, timeoutMs = 10000): Promise<T> {
  const start = Date.now();
  let last = await read();
  while (!ok(last) && Date.now() - start < timeoutMs) {
    await new Promise((r) => setTimeout(r, 200));
    last = await read();
  }
  return last;
}
