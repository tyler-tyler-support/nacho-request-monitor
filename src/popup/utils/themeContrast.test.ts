import { BASE_THEMES } from './baseThemes';
import { contrastRatio, generateTheme } from './themeColors';

const AA = 4.5; // WCAG 2.x, normal-size text
const themes = Object.entries(BASE_THEMES);

describe('contrastRatio (WCAG 2.x)', () => {
  it('is 21:1 for black on white and 1:1 for identical colors', () => {
    expect(contrastRatio('hsl(0 0% 0%)', 'hsl(0 0% 100%)')).toBeCloseTo(21, 1);
    expect(contrastRatio('hsl(210 40% 50%)', 'hsl(210 40% 50%)')).toBe(1);
  });

  it('is symmetric', () => {
    const a = 'hsl(220 90% 40%)';
    const b = 'hsl(0 0% 98%)';
    expect(contrastRatio(a, b)).toBeCloseTo(contrastRatio(b, a), 10);
  });

  it('matches a known reference value (#767676 on white is the 4.54:1 AA threshold)', () => {
    // #767676 = hsl(0 0% 46.27%)
    expect(contrastRatio('hsl(0 0% 46.27%)', 'hsl(0 0% 100%)')).toBeCloseTo(4.54, 1);
  });
});

describe('every built-in theme meets WCAG AA for its text', () => {
  const PAIRS: [string, string, string][] = [
    ['body text on the page', '--foreground', '--background'],
    ['text on cards', '--card-foreground', '--card'],
    ['secondary text on the page', '--muted-foreground', '--background'],
    ['secondary text on muted surfaces', '--muted-foreground', '--muted'],
    ['button label on the primary color', '--primary-foreground', '--primary'],
    ['error button label on the destructive color', '--destructive-foreground', '--destructive'],
  ];

  it.each(PAIRS)('%s', (_label, fg, bg) => {
    const failures = themes
      .map(([name, base]) => {
        const vars = generateTheme(base);
        return { name, ratio: contrastRatio(vars[fg], vars[bg]) };
      })
      .filter((r) => r.ratio < AA)
      .map((r) => `${r.name} ${r.ratio.toFixed(2)}:1`);
    expect(failures).toEqual([]);
  });

  it('keeps secondary text visibly softer than body text (it must not collapse to the same color)', () => {
    const sameAsBody = themes
      .filter(([, base]) => {
        const vars = generateTheme(base);
        return vars['--muted-foreground'] === vars['--foreground'] || contrastRatio(vars['--muted-foreground'], vars['--foreground']) < 1.15;
      })
      .map(([name]) => name);
    expect(sameAsBody).toEqual([]);
  });
});
