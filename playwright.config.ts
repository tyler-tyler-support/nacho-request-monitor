import { defineConfig } from '@playwright/test';

// Real-extension e2e: loads the built dist/ in Chromium. Run with `npm run test:e2e` (builds first).
export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.e2e.ts',
  outputDir: 'test-results',
  // One persistent browser context (extensions need one) shared by every test.
  workers: 1,
  fullyParallel: false,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['./e2e/reporter.ts']],
});
