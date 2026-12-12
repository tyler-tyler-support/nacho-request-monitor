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
    expect(files).toEqual(expect.arrayContaining(['ci.yml', 'pages.yml']));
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
