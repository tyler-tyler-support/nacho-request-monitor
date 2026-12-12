import fs from 'fs';
import path from 'path';
import { expect, test } from '@playwright/test';

const DIST = path.resolve(__dirname, '../dist');

// #9: the popup's initial bundle was 1.5 MB because Recharts, the JSON viewer and every tab loaded up front.
// Heavy tabs are now lazy-loaded; this keeps the first load small and proves code splitting is still on.
const INITIAL_BUDGET_BYTES = 1_075_000; // measured 1,010,626 after lazy loading (was 1,577,596)

const jsFiles = () => fs.readdirSync(DIST).filter((f) => f.endsWith('.js'));
const size = (f: string) => fs.statSync(path.join(DIST, f)).size;

test.describe('popup bundle size', () => {
  test('keeps the initial popup.js under budget', () => {
    expect(size('popup.js')).toBeLessThanOrEqual(INITIAL_BUDGET_BYTES);
  });

  test('splits the heavy tabs into separate lazy chunks', () => {
    const chunks = jsFiles().filter((f) => f !== 'popup.js' && f !== 'background.js');
    expect(chunks.length).toBeGreaterThanOrEqual(3);
    // the lazy chunks hold real weight (Recharts etc.), not empty stubs
    expect(chunks.reduce((sum, f) => sum + size(f), 0)).toBeGreaterThan(200_000);
  });

  test('does not put the service worker through the split', () => {
    expect(size('background.js')).toBeLessThan(50_000);
  });
});
