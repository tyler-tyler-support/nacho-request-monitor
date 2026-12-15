import { defineConfig } from '@playwright/test';

// Opt-in e2e that talks to real Socrata portals (needs network). Run with `npm run test:e2e:live`.
export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.live.ts',
  outputDir: 'test-results',
  workers: 1,
  fullyParallel: false,
  retries: 1,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [['./e2e/reporter.ts']],
});
