import fs from 'fs';
import path from 'path';

// #10: GitHub is retiring the Node 20 runtime for actions. Keep the workflows on versions that run on
// Node 24, and use one Node version for building in every workflow.
const DIR = path.resolve(__dirname, '../../.github/workflows');
const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.yml'));
const read = (f: string) => fs.readFileSync(path.join(DIR, f), 'utf8');

// First major version of each first-party action that runs on Node 24.
const MIN_MAJOR: Record<string, number> = {
  'actions/checkout': 5,
  'actions/setup-node': 5,
  'actions/configure-pages': 6,
  'actions/upload-pages-artifact': 5,
  'actions/deploy-pages': 5,
  'actions/upload-artifact': 5,
};

describe('GitHub Actions workflows', () => {
  it('has the workflows we rely on', () => {
    expect(files).toEqual(expect.arrayContaining(['ci.yml', 'pages.yml', 'release.yml']));
  });

  it.each(files)('%s uses only action versions that run on Node 24', (file) => {
    const uses = [...read(file).matchAll(/uses:\s*(actions\/[\w-]+)@v(\d+)/g)].map((m) => ({ action: m[1], major: Number(m[2]) }));
    expect(uses.length).toBeGreaterThan(0);
    const outdated = uses.filter((u) => u.action in MIN_MAJOR && u.major < MIN_MAJOR[u.action]).map((u) => `${u.action}@v${u.major}`);
    expect(outdated).toEqual([]);
  });

  it('uses the same Node version for the build in every workflow', () => {
    const versions = new Set(files.flatMap((f) => [...read(f).matchAll(/node-version:\s*(\d+)/g)].map((m) => m[1])));
    expect([...versions]).toHaveLength(1);
    expect(Number([...versions][0])).toBeGreaterThanOrEqual(22);
  });
});

describe('CI test step (#5)', () => {
  it('runs the unit tests with coverage so the thresholds in jest.config.js are enforced', () => {
    expect(read('ci.yml')).toMatch(/run:\s*npm run test:coverage/);
  });

  it('has coverage thresholds that are real (not zero) for every metric', () => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { coverageThreshold } = jest.requireActual('../../jest.config.js') as { coverageThreshold: { global: Record<string, number> } };
    for (const metric of ['statements', 'branches', 'functions', 'lines']) {
      expect(coverageThreshold.global[metric]).toBeGreaterThanOrEqual(60);
    }
  });
});

describe('release workflow (#20)', () => {
  const release = () => read('release.yml');

  it('runs on version tags and can be dry-run by hand', () => {
    expect(release()).toMatch(/tags:\s*\[\s*'v\*'\s*\]/);
    expect(release()).toMatch(/workflow_dispatch:/);
  });

  it('verifies the tag against the manifest, tests, packages, and publishes the zip with generated notes', () => {
    const text = release();
    expect(text).toMatch(/check-release-version\.js/);
    expect(text).toMatch(/npm test/);
    expect(text).toMatch(/npm run package/);
    expect(text).toMatch(/gh release create/);
    expect(text).toMatch(/--generate-notes/);
    expect(text).toMatch(/nacho-request-monitor\.zip/);
  });

  it('only publishes for real tag pushes, never for a dry run', () => {
    expect(release()).toMatch(/if:\s*github\.event_name == 'push'[\s\S]*gh release create/);
  });

  it('has the permission to create releases and nothing broader', () => {
    expect(release()).toMatch(/permissions:\s*\n\s*contents:\s*write/);
  });

  it('passes the tag through an environment variable, not interpolated into the shell command', () => {
    expect(release()).not.toMatch(/run:[^\n]*\$\{\{\s*inputs\./);
    expect(release()).not.toMatch(/run:[^\n]*\$\{\{\s*github\.ref_name/);
  });
});
