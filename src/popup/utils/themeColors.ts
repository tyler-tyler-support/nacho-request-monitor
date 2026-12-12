/**
 * Utility functions for calculating derived theme colors from base colors
 */

interface HSL {
  h: number;
  s: number;
  l: number;
}

/**
 * Parse HSL string to object
 */
function parseHSL(hsl: string): HSL {
  const match = hsl.match(/hsl\(\s*(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)%\s+(\d+(?:\.\d+)?)%\s*\)/);
  if (!match) throw new Error(`Invalid HSL: ${hsl}`);
  return {
    h: parseFloat(match[1]),
    s: parseFloat(match[2]),
    l: parseFloat(match[3]),
  };
}

// Keep up to 2 decimals and drop float noise (0.1 + 0.2 -> 0.3, not 0.30000000000000004).
const round = (n: number): number => Math.round(n * 100) / 100;

/**
 * Convert HSL object back to string
 */
function hslToString(hsl: HSL): string {
  return `hsl(${round(hsl.h)} ${round(hsl.s)}% ${round(hsl.l)}%)`;
}

/**
 * Lighten a color by increasing lightness
 */
export function lighten(color: string, amount: number): string {
  const hsl = parseHSL(color);
  return hslToString({
    ...hsl,
    l: Math.min(100, hsl.l + amount),
  });
}

/**
 * Darken a color by decreasing lightness
 */
export function darken(color: string, amount: number): string {
  const hsl = parseHSL(color);
  return hslToString({
    ...hsl,
    l: Math.max(0, hsl.l - amount),
  });
}

/**
 * Reduce saturation (make more muted/gray)
 */
export function desaturate(color: string, amount: number): string {
  const hsl = parseHSL(color);
  return hslToString({
    ...hsl,
    s: Math.max(0, hsl.s - amount),
  });
}

/**
 * Generate a complete theme from base colors
 */
export interface BaseThemeColors {
  primary: string;
  background: string;
  foreground: string;
  destructive?: string;
}

export function generateTheme(base: BaseThemeColors): Record<string, string> {
  const primary = base.primary;
  const background = base.background;
  const foreground = base.foreground;
  const destructive = base.destructive || 'hsl(0 84% 60%)';

  // Parse background to determine if it's light or dark theme
  const bgHSL = parseHSL(background);
  const isLight = bgHSL.l > 50;

  return {
    '--background': background,
    '--foreground': foreground,

    // Cards are always white for light themes, lighter for dark themes
    '--card': isLight ? 'hsl(0 0% 100%)' : lighten(background, 3),
    '--card-foreground': foreground,

    // Popover same as card
    '--popover': isLight ? 'hsl(0 0% 100%)' : lighten(background, 3),
    '--popover-foreground': foreground,

    // Primary colors
    '--primary': primary,
    '--primary-foreground': isLight ? lighten(background, 50) : darken(background, 50),

    // Secondary is a muted version of background
    '--secondary': isLight ? darken(background, 4) : lighten(background, 8),
    '--secondary-foreground': primary,

    // Muted is even more subtle
    '--muted': isLight ? darken(background, 4) : lighten(background, 8),
    '--muted-foreground': isLight ? darken(foreground, 35) : lighten(foreground, 35),

    // Accent same as secondary
    '--accent': isLight ? darken(background, 4) : lighten(background, 8),
    '--accent-foreground': primary,

    // Destructive (errors/warnings)
    '--destructive': destructive,
    '--destructive-foreground': isLight ? lighten(background, 50) : darken(background, 50),

    // Borders and inputs
    '--border': isLight ? darken(background, 10) : lighten(background, 10),
    '--input': isLight ? darken(background, 10) : lighten(background, 10),
    '--ring': primary,

    // Charts - variations of primary color
    '--chart-1': primary,
    '--chart-2': lighten(primary, 8),
    '--chart-3': lighten(primary, 16),
    '--chart-4': lighten(primary, 24),
    '--chart-5': lighten(primary, 32),

    // Sidebar mirrors main theme
    '--sidebar': background,
    '--sidebar-foreground': foreground,
    '--sidebar-primary': primary,
    '--sidebar-primary-foreground': isLight ? lighten(background, 50) : darken(background, 50),
    '--sidebar-accent': isLight ? darken(background, 4) : lighten(background, 8),
    '--sidebar-accent-foreground': foreground,
    '--sidebar-border': isLight ? darken(background, 10) : lighten(background, 10),
    '--sidebar-ring': primary,
  };
}
