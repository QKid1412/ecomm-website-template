/**
 * Store themes. A theme is a set of colour tokens (HSL triplets, read by Tailwind as
 * `hsl(var(--token))`) plus a corner radius; the studio picks one, optionally overrides the
 * background, button and accent colours and the corners, and chooses fonts. Components only ever
 * use the semantic tokens, so a new theme is a new entry here — see THEMES.md.
 */

export type Tokens = Record<
  | 'background'
  | 'foreground'
  | 'surface'
  | 'surface-muted'
  | 'surface-inverse'
  | 'card'
  | 'card-foreground'
  | 'popover'
  | 'popover-foreground'
  | 'primary'
  | 'primary-foreground'
  | 'secondary'
  | 'secondary-foreground'
  | 'muted'
  | 'muted-foreground'
  | 'accent'
  | 'accent-foreground'
  | 'gold'
  | 'gold-foreground'
  | 'destructive'
  | 'destructive-foreground'
  | 'success'
  | 'success-foreground'
  | 'border'
  | 'input'
  | 'ring'
  | 'radius',
  string
>;

export interface ThemePreset {
  name: string;
  description: string;
  dark: boolean;
  tokens: Tokens;
}

/** Light presets share their status colours; only the character tokens differ. */
const status = {
  destructive: '6 44% 44%',
  'destructive-foreground': '0 0% 100%',
  success: '152 22% 34%',
  'success-foreground': '0 0% 100%',
};

/** Status colours tuned for dark backgrounds. */
const darkStatus = {
  destructive: '4 70% 62%',
  'destructive-foreground': '30 8% 8%',
  success: '150 35% 55%',
  'success-foreground': '30 8% 8%',
};

export const THEMES = {
  atelier: {
    name: 'Atelier',
    description: 'Warm ivory and ink with a single bronze accent; editorial serif headings.',
    dark: false,
    tokens: {
      background: '38 44% 96%',
      foreground: '30 13% 9%',
      surface: '0 0% 100%',
      'surface-muted': '38 38% 92%',
      'surface-inverse': '30 13% 9%',
      card: '0 0% 100%',
      'card-foreground': '30 13% 9%',
      popover: '0 0% 100%',
      'popover-foreground': '30 13% 9%',
      primary: '30 13% 9%',
      'primary-foreground': '38 44% 96%',
      secondary: '38 38% 92%',
      'secondary-foreground': '30 13% 9%',
      muted: '38 38% 92%',
      'muted-foreground': '30 9% 38%',
      accent: '38 38% 92%',
      'accent-foreground': '30 13% 9%',
      gold: '35 35% 45%',
      'gold-foreground': '38 44% 96%',
      ...status,
      border: '36 29% 86%',
      input: '36 29% 86%',
      ring: '30 13% 9%',
      radius: '0.125rem',
    },
  },
  minimal: {
    name: 'Minimal',
    description: 'White, near-black and a cool slate accent; clean and product-first.',
    dark: false,
    tokens: {
      background: '0 0% 100%',
      foreground: '222 22% 10%',
      surface: '0 0% 100%',
      'surface-muted': '220 14% 96%',
      'surface-inverse': '222 22% 10%',
      card: '0 0% 100%',
      'card-foreground': '222 22% 10%',
      popover: '0 0% 100%',
      'popover-foreground': '222 22% 10%',
      primary: '222 22% 10%',
      'primary-foreground': '0 0% 100%',
      secondary: '220 14% 96%',
      'secondary-foreground': '222 22% 10%',
      muted: '220 14% 96%',
      'muted-foreground': '220 9% 40%',
      accent: '220 14% 96%',
      'accent-foreground': '222 22% 10%',
      gold: '215 25% 42%',
      'gold-foreground': '0 0% 100%',
      ...status,
      border: '220 13% 89%',
      input: '220 13% 85%',
      ring: '222 22% 10%',
      radius: '0.375rem',
    },
  },
  sage: {
    name: 'Sage',
    description: 'Soft green-grey neutrals and a botanical accent; calm and natural.',
    dark: false,
    tokens: {
      background: '90 14% 96%',
      foreground: '150 14% 12%',
      surface: '0 0% 100%',
      'surface-muted': '90 12% 91%',
      'surface-inverse': '150 14% 12%',
      card: '0 0% 100%',
      'card-foreground': '150 14% 12%',
      popover: '0 0% 100%',
      'popover-foreground': '150 14% 12%',
      primary: '150 18% 18%',
      'primary-foreground': '90 14% 96%',
      secondary: '90 12% 91%',
      'secondary-foreground': '150 14% 12%',
      muted: '90 12% 91%',
      'muted-foreground': '150 7% 36%',
      accent: '90 12% 91%',
      'accent-foreground': '150 14% 12%',
      gold: '140 22% 36%',
      'gold-foreground': '90 14% 96%',
      ...status,
      border: '90 10% 84%',
      input: '90 10% 80%',
      ring: '150 18% 18%',
      radius: '0.75rem',
    },
  },
  noir: {
    name: 'Noir',
    description: 'A dark storefront: charcoal, warm white and a gold accent.',
    dark: true,
    tokens: {
      background: '30 8% 8%',
      foreground: '38 30% 92%',
      surface: '30 7% 11%',
      'surface-muted': '30 6% 14%',
      'surface-inverse': '38 30% 92%',
      card: '30 7% 11%',
      'card-foreground': '38 30% 92%',
      popover: '30 7% 11%',
      'popover-foreground': '38 30% 92%',
      primary: '38 30% 92%',
      'primary-foreground': '30 8% 8%',
      secondary: '30 6% 16%',
      'secondary-foreground': '38 30% 92%',
      muted: '30 6% 16%',
      'muted-foreground': '35 10% 66%',
      accent: '30 6% 16%',
      'accent-foreground': '38 30% 92%',
      gold: '40 55% 60%',
      'gold-foreground': '30 8% 8%',
      ...darkStatus,
      border: '30 6% 22%',
      input: '30 6% 26%',
      ring: '38 30% 92%',
      radius: '0.125rem',
    },
  },
  harbour: {
    name: 'Harbour',
    description: 'Cool off-white, deep navy buttons and a coral accent; bright and friendly.',
    dark: false,
    tokens: {
      background: '210 33% 98%',
      foreground: '218 40% 14%',
      surface: '0 0% 100%',
      'surface-muted': '210 30% 94%',
      'surface-inverse': '218 40% 14%',
      card: '0 0% 100%',
      'card-foreground': '218 40% 14%',
      popover: '0 0% 100%',
      'popover-foreground': '218 40% 14%',
      primary: '218 54% 24%',
      'primary-foreground': '0 0% 100%',
      secondary: '210 30% 94%',
      'secondary-foreground': '218 40% 14%',
      muted: '210 30% 94%',
      'muted-foreground': '216 15% 38%',
      accent: '210 30% 94%',
      'accent-foreground': '218 40% 14%',
      gold: '8 64% 50%',
      'gold-foreground': '0 0% 100%',
      ...status,
      border: '212 24% 87%',
      input: '212 22% 82%',
      ring: '218 54% 24%',
      radius: '0.5rem',
    },
  },
} satisfies Record<string, ThemePreset>;

export type ThemeId = keyof typeof THEMES;
export const THEME_IDS = Object.keys(THEMES) as ThemeId[];
export const isThemeId = (value: unknown): value is ThemeId =>
  typeof value === 'string' && value in THEMES;

/** Fonts the store can choose from; each is loaded once in app/layout.tsx. */
export const FONTS = {
  serif: { name: 'Cormorant Garamond (serif)', variable: '--font-cormorant' },
  geometric: { name: 'Jost (geometric sans)', variable: '--font-jost' },
  neutral: { name: 'Inter (neutral sans)', variable: '--font-inter' },
} as const;
export type FontId = keyof typeof FONTS;
export const isFontId = (value: unknown): value is FontId =>
  typeof value === 'string' && value in FONTS;

/** Corner styles; 'theme' keeps the preset's own. */
export const RADII = {
  theme: { name: 'Theme default', value: null },
  square: { name: 'Square', value: '0rem' },
  soft: { name: 'Softly rounded', value: '0.375rem' },
  round: { name: 'Rounded', value: '0.75rem' },
} as const;
export type RadiusId = keyof typeof RADII;
export const isRadiusId = (value: unknown): value is RadiusId =>
  typeof value === 'string' && value in RADII;

export interface ThemeChoice {
  preset: ThemeId;
  /** `#rrggbb`, or null for the preset's own accent (badges, highlights, links). */
  accent: string | null;
  /** `#rrggbb`, or null for the preset's own button colour. */
  primary: string | null;
  /** `#rrggbb`, or null for the preset's own background; surfaces and text follow from it. */
  background: string | null;
  radius: RadiusId;
  displayFont: FontId;
  bodyFont: FontId;
}

/** "#b08d57" → "35 35% 52%" (HSL triplet), or null if not a 6-digit hex colour. */
export function hexToHsl(hex: string): string | null {
  const match = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return null;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(match[1].slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  let h = 0;
  let s = 0;
  if (d !== 0) {
    s = d / (1 - Math.abs(2 * l - 1));
    h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
  }
  return `${Math.round(h)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`;
}

const parts = (hsl: string) => {
  const [h, s, l] = hsl.split(' ').map((part) => Number(part.replace('%', '')));
  return { h, s, l };
};
const hsl = (h: number, s: number, l: number) =>
  `${Math.round(h)} ${Math.round(Math.max(0, Math.min(100, s)))}% ${Math.round(Math.max(0, Math.min(100, l)))}%`;

/** Relative luminance (WCAG) of an HSL triplet. */
function luminance(triplet: string) {
  const { h, s, l } = parts(triplet);
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  const channel = (n: number) => {
    const k = (n + h / 30) % 12;
    const value = l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(8) + 0.0722 * channel(4);
}

/** WCAG contrast ratio of two HSL triplets, 1 to 21. */
export function contrastRatio(a: string, b: string) {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

/** Near-black or white, whichever reads better on `triplet`. */
const textOn = (triplet: string) =>
  contrastRatio(triplet, '0 0% 100%') >= contrastRatio(triplet, '30 8% 8%')
    ? '0 0% 100%'
    : '30 8% 8%';

/**
 * Every colour token that follows from a chosen background: surfaces a step lighter or darker,
 * borders further, and text near-black (or near-white on a dark background) in the same hue.
 */
export function backgroundTokens(hex: string): Partial<Tokens> & { dark: boolean } {
  const base = hexToHsl(hex);
  if (!base) return { dark: false };
  const { h, s, l } = parts(base);
  const dark = l < 50;
  const step = dark ? 1 : -1;
  const foreground = hsl(h, Math.min(s, 20), dark ? 94 : 10);
  const muted = hsl(h, s * 0.8, l + step * 5);
  const line = hsl(h, s * 0.5, l + step * 12);
  return {
    dark,
    background: base,
    surface: hsl(h, s, dark ? l + 4 : Math.min(100, l + 4)),
    card: hsl(h, s, dark ? l + 4 : Math.min(100, l + 4)),
    popover: hsl(h, s, dark ? l + 4 : Math.min(100, l + 4)),
    'surface-muted': muted,
    secondary: muted,
    muted,
    accent: muted,
    border: line,
    input: hsl(h, s * 0.5, l + step * 16),
    foreground,
    'card-foreground': foreground,
    'popover-foreground': foreground,
    'secondary-foreground': foreground,
    'accent-foreground': foreground,
    'surface-inverse': foreground,
    'muted-foreground': hsl(h, Math.min(s, 12), dark ? 70 : 36),
    ...(dark ? darkStatus : status),
  };
}

/** The colour tokens in effect for a choice: the preset, then the background and button overrides. */
export function themeTokens(choice: ThemeChoice): { tokens: Tokens; dark: boolean } {
  const preset = THEMES[choice.preset] ?? THEMES.atelier;
  let tokens: Tokens = { ...preset.tokens };
  let dark = preset.dark;
  if (choice.background) {
    const { dark: isDark, ...derived } = backgroundTokens(choice.background);
    if (derived.background) {
      tokens = { ...tokens, ...derived } as Tokens;
      dark = isDark;
      // A background change re-derives the button colour unless one is chosen.
      tokens.primary = tokens.foreground;
      tokens['primary-foreground'] = tokens.background;
      tokens.ring = tokens.foreground;
    }
  }
  const primary = choice.primary ? hexToHsl(choice.primary) : null;
  if (primary) {
    tokens.primary = primary;
    tokens['primary-foreground'] = textOn(primary);
    tokens.ring = primary;
  }
  const accent = choice.accent ? hexToHsl(choice.accent) : null;
  if (accent) {
    tokens.gold = accent;
    tokens['gold-foreground'] = textOn(accent);
  }
  const radius = RADII[choice.radius]?.value;
  if (radius) tokens.radius = radius;
  return { tokens, dark };
}

/**
 * Why a choice would be hard to read, field by field: body text needs 7:1 on the background,
 * secondary text 4.5:1, and buttons 3:1 against the page.
 */
export function themeProblems(
  choice: ThemeChoice
): Partial<Record<'background' | 'primary', string>> {
  const problems: Partial<Record<'background' | 'primary', string>> = {};
  const { tokens } = themeTokens(choice);
  if (
    choice.background &&
    (contrastRatio(tokens.foreground, tokens.background) < 7 ||
      contrastRatio(tokens['muted-foreground'], tokens['surface-muted']) < 4.5)
  ) {
    problems.background = 'Too mid-toned for readable text; choose a lighter or darker colour';
  }
  if (choice.primary && contrastRatio(tokens.primary, tokens.background) < 3) {
    problems.primary = 'Too close to the background for buttons to stand out';
  }
  return problems;
}

/** The CSS custom properties for <html>: the theme's tokens and the fonts. */
export function themeVariables(choice: ThemeChoice): Record<string, string> {
  const { tokens } = themeTokens(choice);
  const variables: Record<string, string> = {};
  for (const [token, value] of Object.entries(tokens)) variables[`--${token}`] = value;
  variables['--font-display'] = `var(${FONTS[choice.displayFont].variable})`;
  variables['--font-body'] = `var(${FONTS[choice.bodyFont].variable})`;
  return variables;
}

/** "35 35% 45%" → "#9a7a4b": the colour pickers show the theme's own colours. */
export function hslToHex(triplet: string): string {
  const [h, s, l] = triplet.split(' ').map((part) => Number(part.replace('%', '')));
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  const channel = (n: number) => {
    const k = (n + h / 30) % 12;
    const value = l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(value * 255)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${channel(0)}${channel(8)}${channel(4)}`;
}
