// #85: a capture must be provably free of customer data before it is shared or committed.
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';

interface Finding {
  rule: string;
  path: string;
  severity: 'error' | 'warn';
}
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { checkText, checkPaths } = jest.requireActual('../../scripts/capture-check.js') as {
  checkText: (text: string, name?: string) => { ok: boolean; findings: Finding[] };
  checkPaths: (paths: string[]) => {
    ok: boolean;
    files: number;
    findings: (Finding & { file: string })[];
  };
};

const cap = (over: Record<string, unknown> = {}) =>
  JSON.stringify({
    formatVersion: 1,
    capture: {
      scraper: 'zendesk',
      host: 'socrata.zendesk.com',
      selectors: [{ selector: 'tr[data-test-id="generic-table-row"]', matches: 3 }],
      skeletons: [
        {
          selector: 'tbody',
          skeleton: { tag: 'td', text: 'xxxx xxxx', attrs: { 'data-test-id': 'cells-id' } },
        },
      ],
      consoleErrors: ['[Zendesk Scraper] Error parsing row 3: xxxx'],
      requests: [{ path: '/api/v2/tickets/:x', queryKeys: ['x'], status: 200 }],
      ...over,
    },
    redactionReport: { textNodes: 2 },
  });

const rules = (text: string) => checkText(text).findings.map((f) => f.rule);

describe('checkText', () => {
  it('passes a clean sanitized capture', () => {
    expect(checkText(cap())).toEqual({ ok: true, findings: [] });
  });

  it('accepts the kept col-id attribute', () => {
    const skeletons = [{ selector: '.ag-root-wrapper', skeleton: { tag: 'div', attrs: { 'col-id': 'statuscode' } } }];
    expect(checkText(cap({ skeletons }))).toEqual({ ok: true, findings: [] });
  });

  it('keeps allow-listed labels as text', () => {
    const c = cap({ skeletons: [{ selector: 's', skeleton: { tag: 'button', text: 'Save' } }] });
    expect(checkText(c).ok).toBe(true);
  });

  it.each([
    ['email', 'jane@acme.com'],
    ['guid', '3f2504e0-4f89-41d3-9a0c-0305e82c3301'],
    ['digits', 'case 12345678'],
    ['url-query', 'https://x.test/a?token=abc'],
    ['token', 'ghp_' + 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4'],
    ['token', 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abc'],
    ['token', 'Bearer abcdef'],
  ])('flags %s in any string', (rule, value) => {
    expect(rules(cap({ consoleErrors: [value] }))).toContain(rule);
  });

  it('flags unmasked free text in a text field', () => {
    const c = cap({ skeletons: [{ selector: 's', skeleton: { tag: 'p', text: 'Jane Doe' } }] });
    const f = checkText(c).findings.find((x) => x.rule === 'free-text');
    expect(f?.severity).toBe('error');
    expect(f?.path).toContain('skeletons[0].skeleton.text');
  });

  it('flags unmasked free text in non-allow-listed attributes', () => {
    const c = cap({
      skeletons: [{ selector: 's', skeleton: { tag: 'p', attrs: { 'aria-label': 'Jane Doe' } } }],
    });
    expect(rules(c)).toContain('free-text');
  });

  it('only warns on capitalized words in ids and classes (framework names are fine)', () => {
    const c = cap({
      skeletons: [{ selector: 's', skeleton: { tag: 'a', classes: ['ms-Link'], id: 'Acme_Corp' } }],
    });
    const res = checkText(c);
    expect(res.ok).toBe(true);
    expect(res.findings.every((f) => f.severity === 'warn')).toBe(true);
    expect(res.findings.length).toBeGreaterThan(0);
  });

  it('never repeats the offending value in findings', () => {
    const res = checkText(cap({ consoleErrors: ['mail jane@acme.com now'] }));
    expect(JSON.stringify(res)).not.toMatch(/jane|acme/);
  });

  it('flags non-JSON content line by line', () => {
    const res = checkText('<div>jane@acme.com</div>', 'page.html');
    expect(res.ok).toBe(false);
    expect(res.findings[0].path).toBe('line 1');
  });
});

describe('checkPaths', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'capcheck-'));
  const good = path.join(tmp, 'good.json');
  const bad = path.join(tmp, 'sub', 'bad.json');
  beforeAll(() => {
    fs.mkdirSync(path.join(tmp, 'sub'));
    fs.writeFileSync(good, cap());
    fs.writeFileSync(bad, cap({ consoleErrors: ['jane@acme.com'] }));
  });

  it('recurses into directories and reports the file of each finding', () => {
    const res = checkPaths([tmp]);
    expect(res.files).toBe(2);
    expect(res.ok).toBe(false);
    expect(res.findings.every((f) => f.file === bad)).toBe(true);
  });

  it('exits non-zero with a short report from the CLI on findings, zero when clean', () => {
    const run = (p: string) => {
      try {
        return {
          code: 0,
          out: execFileSync('node', ['scripts/capture-check.js', p], { encoding: 'utf8' }),
        };
      } catch (e) {
        const err = e as { status: number; stdout: string };
        return { code: err.status, out: err.stdout };
      }
    };
    expect(run(good).code).toBe(0);
    const res = run(bad);
    expect(res.code).toBe(1);
    expect(res.out).toMatch(/email/);
    expect(res.out).not.toMatch(/jane|acme/);
  });

  it('exits non-zero with usage when given no path or a missing file', () => {
    expect(() => execFileSync('node', ['scripts/capture-check.js'], { stdio: 'pipe' })).toThrow();
    expect(() =>
      execFileSync('node', ['scripts/capture-check.js', path.join(tmp, 'nope.json')], {
        stdio: 'pipe',
      })
    ).toThrow();
  });
});

describe('repo guards', () => {
  const root = path.resolve(__dirname, '../..');

  it('git-ignores the raw capture folder', () => {
    const out = execFileSync('git', ['check-ignore', 'captures-raw/x.json'], {
      cwd: root,
      encoding: 'utf8',
    });
    expect(out.trim()).toBe('captures-raw/x.json');
  });

  it('every committed fixture capture passes the check', () => {
    const dir = path.join(root, 'fixtures/captures');
    if (!fs.existsSync(dir)) return;
    const res = checkPaths([dir]);
    expect(res.findings.filter((f) => f.severity === 'error')).toEqual([]);
  });

  it('exposes npm run capture:check', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    expect(pkg.scripts['capture:check']).toBe('node scripts/capture-check.js');
  });
});
