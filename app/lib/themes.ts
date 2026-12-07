/**
 * Store themes. A theme is a set of colour tokens (HSL triplets, read by Tailwind as
 * `hsl(var(--token))`) plus a corner radius; the studio picks one, optionally overrides the accent
 * colour, and chooses fonts. Components only ever use the semantic tokens, so a new theme is a new
 * entry here — see THEMES.md.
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
      destructive: '4 70% 62%',
      'destructive-foreground': '30 8% 8%',
      success: '150 35% 55%',
      'success-foreground': '30 8% 8%',
      border: '30 6% 22%',
      input: '30 6% 26%',
      ring: '38 30% 92%',
      radius: '0.125rem',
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

export interface ThemeChoice {
  preset: ThemeId;
  /** `#rrggbb`, or null for the preset's own accent. */
  accent: string | null;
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

/** The CSS custom properties for <html>: the preset's tokens, the accent, and the fonts. */
export function themeVariables(choice: ThemeChoice): Record<string, string> {
  const preset = THEMES[choice.preset] ?? THEMES.atelier;
  const variables: Record<string, string> = {};
  for (const [token, value] of Object.entries(preset.tokens)) variables[`--${token}`] = value;
  const accent = choice.accent ? hexToHsl(choice.accent) : null;
  if (accent) {
    variables['--gold'] = accent;
    // Light text on dark accents, dark text on light ones.
    const lightness = Number(accent.split(' ')[2].replace('%', ''));
    variables['--gold-foreground'] = lightness > 60 ? '30 8% 8%' : '0 0% 100%';
  }
  variables['--font-display'] = `var(${FONTS[choice.displayFont].variable})`;
  variables['--font-body'] = `var(${FONTS[choice.bodyFont].variable})`;
  return variables;
}
