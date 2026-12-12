import { contrastRatio, darken, desaturate, generateTheme, lighten } from './themeColors';

describe('hsl helpers', () => {
  it('lightens and darkens by points of lightness, clamped to 0-100', () => {
    expect(lighten('hsl(220 40% 50%)', 10)).toBe('hsl(220 40% 60%)');
    expect(lighten('hsl(220 40% 95%)', 20)).toBe('hsl(220 40% 100%)');
    expect(darken('hsl(220 40% 50%)', 10)).toBe('hsl(220 40% 40%)');
    expect(darken('hsl(220 40% 5%)', 20)).toBe('hsl(220 40% 0%)');
  });

  it('desaturates, never below 0', () => {
    expect(desaturate('hsl(220 40% 50%)', 15)).toBe('hsl(220 25% 50%)');
    expect(desaturate('hsl(220 10% 50%)', 30)).toBe('hsl(220 0% 50%)');
  });

  it('accepts decimal values and keeps their precision (#71)', () => {
    expect(lighten('hsl(240 10% 3.9%)', 10)).toBe('hsl(240 10% 13.9%)');
    expect(darken('hsl(240.5 10.5% 50.5%)', 0.5)).toBe('hsl(240.5 10.5% 50%)');
    expect(desaturate('hsl(240 10.5% 3.9%)', 0.5)).toBe('hsl(240 10% 3.9%)');
  });

  it('does not emit float noise such as 0.30000000000000004', () => {
    expect(lighten('hsl(10 20% 0.2%)', 0.1)).toBe('hsl(10 20% 0.3%)');
  });

  it('rejects colors that are not in "hsl(h s% l%)" form', () => {
    expect(() => lighten('#336699', 5)).toThrow(/Invalid HSL/);
    expect(() => darken('red', 5)).toThrow(/Invalid HSL/);
  });
});

describe('generateTheme', () => {
  const light = generateTheme({ primary: 'hsl(220 90% 40%)', background: 'hsl(0 0% 98%)', foreground: 'hsl(222 47% 11%)' });
  const dark = generateTheme({ primary: 'hsl(220 90% 70%)', background: 'hsl(222 20% 8%)', foreground: 'hsl(210 40% 96%)' });

  it('passes the three base colors straight through', () => {
    expect(light['--background']).toBe('hsl(0 0% 98%)');
    expect(light['--foreground']).toBe('hsl(222 47% 11%)');
    expect(light['--primary']).toBe('hsl(220 90% 40%)');
    expect(light['--ring']).toBe('hsl(220 90% 40%)');
  });

  it('uses white cards on light themes and lighter-than-background cards on dark ones', () => {
    expect(light['--card']).toBe('hsl(0 0% 100%)');
    expect(dark['--card']).toBe('hsl(222 20% 11%)');
  });

  it('derives borders and muted surfaces in the right direction for light vs dark', () => {
    expect(light['--border']).toBe('hsl(0 0% 88%)'); // darker than the background
    expect(dark['--border']).toBe('hsl(222 20% 18%)'); // lighter than the background
    expect(light['--muted']).toBe('hsl(0 0% 94%)');
    expect(dark['--muted']).toBe('hsl(222 20% 16%)');
  });

  it('builds five chart colors that step up from the primary', () => {
    expect(light['--chart-1']).toBe('hsl(220 90% 40%)');
    expect(light['--chart-2']).toBe('hsl(220 90% 48%)');
    expect(light['--chart-5']).toBe('hsl(220 90% 72%)');
  });

  it('defaults the destructive color and honors an override', () => {
    // deep enough that a white label meets WCAG AA (the former hsl(0 84% 60%) was only ~3.7:1)
    expect(light['--destructive']).toBe('hsl(0 84% 45%)');
    expect(contrastRatio(light['--destructive-foreground'], light['--destructive'])).toBeGreaterThanOrEqual(4.5);
    const custom = generateTheme({ primary: 'hsl(1 1% 1%)', background: 'hsl(0 0% 100%)', foreground: 'hsl(0 0% 0%)', destructive: 'hsl(10 90% 50%)' });
    expect(custom['--destructive']).toBe('hsl(10 90% 50%)');
  });

  it('only emits CSS custom properties with defined hsl values', () => {
    for (const [name, value] of Object.entries(light)) {
      expect(name.startsWith('--')).toBe(true);
      expect(value).toMatch(/^hsl\(\d+ \d+% \d+%\)$/);
    }
  });
});

describe('generateTheme text colors (#73, #33)', () => {
  const ratio = (vars: Record<string, string>, fg: string, bg: string) => contrastRatio(vars[fg], vars[bg]);

  it('softens secondary text on a light theme instead of collapsing to black', () => {
    const vars = generateTheme({ primary: 'hsl(220 90% 40%)', background: 'hsl(0 0% 98%)', foreground: 'hsl(240 10% 3.9%)' });
    expect(vars['--muted-foreground']).not.toBe(vars['--foreground']);
    expect(vars['--muted-foreground']).toBe('hsl(240 10% 38.9%)');
    expect(ratio(vars, '--muted-foreground', '--background')).toBeGreaterThanOrEqual(4.5);
    expect(ratio(vars, '--muted-foreground', '--muted')).toBeGreaterThanOrEqual(4.5);
  });

  it('softens secondary text on a dark theme toward the background', () => {
    const vars = generateTheme({ primary: 'hsl(220 90% 70%)', background: 'hsl(222 20% 8%)', foreground: 'hsl(210 40% 96%)' });
    expect(vars['--muted-foreground']).not.toBe(vars['--foreground']);
    expect(ratio(vars, '--muted-foreground', '--background')).toBeGreaterThanOrEqual(4.5);
  });

  it('never softens below AA: a mid-tone foreground only moves as far as stays readable', () => {
    const vars = generateTheme({ primary: 'hsl(215 14% 34%)', background: 'hsl(210 40% 98%)', foreground: 'hsl(215 20% 35%)' });
    expect(ratio(vars, '--muted-foreground', '--muted')).toBeGreaterThanOrEqual(4.5);
  });

  it('picks the button label that is readable on the primary color', () => {
    const palePrimary = generateTheme({ primary: 'hsl(180 60% 85%)', background: 'hsl(0 0% 100%)', foreground: 'hsl(0 0% 10%)' });
    expect(palePrimary['--primary-foreground']).toBe('hsl(0 0% 0%)'); // white would be ~1.3:1
    const deepPrimary = generateTheme({ primary: 'hsl(220 90% 30%)', background: 'hsl(0 0% 100%)', foreground: 'hsl(0 0% 10%)' });
    expect(deepPrimary['--primary-foreground']).toBe('hsl(0 0% 100%)'); // white is the convention when it passes
  });

  it('keeps the destructive label readable even for a custom destructive color', () => {
    const vars = generateTheme({ primary: 'hsl(220 90% 40%)', background: 'hsl(0 0% 100%)', foreground: 'hsl(0 0% 10%)', destructive: 'hsl(0 100% 80%)' });
    expect(ratio(vars, '--destructive-foreground', '--destructive')).toBeGreaterThanOrEqual(4.5);
  });
});
