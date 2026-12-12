import fs from 'fs';
import path from 'path';

const css = fs.readFileSync(path.join(__dirname, '../globals.css'), 'utf8');

// Every Forge token that a theme must drive, so all themes (built-in, custom, dark) get the full set.
const REQUIRED = [
  'primary', 'on-primary', 'primary-container', 'on-primary-container',
  'secondary', 'on-secondary', 'secondary-container', 'on-secondary-container',
  'tertiary', 'on-tertiary',
  'error', 'on-error', 'error-container', 'on-error-container',
  'surface', 'on-surface', 'surface-container', 'surface-container-low', 'surface-container-high',
  'surface-dim', 'surface-bright', 'on-surface-container',
  'outline', 'outline-low', 'outline-medium', 'outline-high',
  'text-high', 'text-medium', 'text-low', 'text-lowest',
  'brand', 'on-brand',
];

describe('globals.css Forge theme mapping', () => {
  it.each(REQUIRED)('defines --forge-theme-%s', (name) => {
    expect(css).toMatch(new RegExp(`--forge-theme-${name}:\\s*[^;]+;`));
  });

  it('derives Forge tokens from the shared theme variables (so generateTheme drives them)', () => {
    expect(css).toMatch(/--forge-theme-primary:\s*var\(--primary\)/);
    expect(css).toMatch(/--forge-theme-surface:\s*var\(--background\)/);
    expect(css).toMatch(/--forge-theme-on-surface:\s*var\(--foreground\)/);
    expect(css).toMatch(/--forge-theme-error:\s*var\(--destructive\)/);
    expect(css).toMatch(/--forge-theme-outline:\s*var\(--border\)/);
  });
});
