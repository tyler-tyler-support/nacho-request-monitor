import { BASE_THEMES } from './baseThemes';
import { generateTheme } from './themeColors';

const themes = Object.entries(BASE_THEMES);

describe('built-in themes (#71)', () => {
  it('has the themes the Settings tab offers', () => {
    expect(themes.length).toBeGreaterThanOrEqual(60);
    expect(BASE_THEMES.default).toBeDefined();
    expect(BASE_THEMES['default light']).toBeDefined();
  });

  // "default" and "default light" use hsl(240 10% 3.9%), which the parser used to reject.
  it.each(themes)('%s generates a complete theme without throwing', (_name, base) => {
    const vars = generateTheme(base);
    for (const key of ['--background', '--foreground', '--primary', '--card', '--muted', '--border', '--destructive', '--chart-5']) {
      expect(vars[key]).toBeDefined();
    }
  });
});
