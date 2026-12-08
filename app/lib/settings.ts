/**
 * The store's settings: its name, every visitor-facing text, shipping rules and theme. One
 * validated document, edited in the studio (/admin/settings). Nothing here is secret — the whole
 * document is shown to visitors — so it may be passed to client components.
 *
 * Pure module: shared by the server, the studio form and the tests.
 */

import { LOW_STOCK_THRESHOLD } from './stock';
import { isFontId, isThemeId, type ThemeChoice } from './themes';

export interface TextItem {
  title: string;
  text: string;
}

export interface StoreSettings {
  name: string;
  tagline: string;
  contactEmail: string;
  /** The strip above the header; empty hides it. */
  announcement: string;
  seo: { title: string; description: string };
  hero: {
    eyebrow: string;
    title: string;
    subtitle: string;
    primaryCta: string;
    secondaryCta: string;
    /** Up to three short points beside the headline. */
    highlights: TextItem[];
  };
  /** The "how it's made" section; hidden when there are no steps. */
  story: { eyebrow: string; title: string; steps: TextItem[] };
  /** A pull quote between product sections; hidden when empty. */
  quote: { text: string; attribution: string };
  /** Up to three promises above the footer; hidden when empty. */
  promises: TextItem[];
  about: { title: string; intro: string; body: string };
  policies: { shipping: string; care: string };
  footerNote: string;
  shipping: {
    /** Charged when the order is below `freeFromCents`. */
    flatRateCents: number;
    /** Free shipping from this subtotal (after discounts); null: never free. */
    freeFromCents: number | null;
  };
  inventory: {
    /** At or below this, a variant shows "Only N left" and counts as low stock in the studio. */
    lowStockThreshold: number;
  };
  theme: ThemeChoice;
}

export const DEFAULT_SETTINGS: StoreSettings = {
  name: 'Sample Store',
  tagline: 'Thoughtfully made goods for everyday use',
  contactEmail: '',
  announcement: 'Free shipping on orders from $150',
  seo: { title: '', description: '' },
  hero: {
    eyebrow: 'New season',
    title: 'Well-made things, chosen with care.',
    subtitle:
      'A small catalogue of products we would use ourselves, made in limited runs and shipped from our studio.',
    primaryCta: 'Shop the collection',
    secondaryCta: 'About us',
    highlights: [
      { title: 'Small batches', text: 'Made in limited runs' },
      { title: 'Considered materials', text: 'Chosen to last' },
      { title: 'Easy returns', text: 'Within 30 days' },
    ],
  },
  story: {
    eyebrow: 'How we work',
    title: 'From sketch to your door, one step at a time.',
    steps: [
      { title: 'Design', text: 'Every product starts as a sketch and a prototype we live with.' },
      { title: 'Make', text: 'Produced in small runs so each one can be checked.' },
      { title: 'Check', text: 'Inspected by hand before it is packed.' },
      { title: 'Ship', text: 'Sent in recyclable packaging, tracked to your door.' },
    ],
  },
  quote: {
    text: 'Buy less, choose well, make it last.',
    attribution: 'Our studio notes',
  },
  promises: [
    {
      title: 'Secure checkout',
      text: 'Payments are handled by Stripe; card details never reach us.',
    },
    { title: 'Free shipping from $150', text: 'Flat-rate shipping below that.' },
    { title: '30-day returns', text: 'Unused items can be returned within 30 days.' },
  ],
  about: {
    title: 'About us',
    intro: 'A small, independent store.',
    body: 'Tell your story here: who you are, what you make, and why.\n\nEdit this text in the studio under Settings → About.',
  },
  policies: {
    shipping:
      'Free shipping on orders from $150; flat-rate shipping below that. Orders leave within two working days. Unused items can be returned within 30 days.',
    care: 'Care instructions for your products go here.',
  },
  footerNote: 'An independent store.',
  shipping: { flatRateCents: 800, freeFromCents: 15000 },
  inventory: { lowStockThreshold: LOW_STOCK_THRESHOLD },
  theme: { preset: 'atelier', accent: null, displayFont: 'serif', bodyFont: 'geometric' },
};

export type FieldErrors = Record<string, string>;
type Parsed<T> = { ok: true; value: T } | { ok: false; errors: FieldErrors };

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Validates a complete settings document from the studio. Every field is required (the form
 * always sends the whole document); unknown keys are refused at every level.
 */
export function parseSettings(input: unknown): Parsed<StoreSettings> {
  const errors: FieldErrors = {};

  function text(source: unknown, path: string, max: number, required = false): string {
    if (typeof source !== 'string') {
      errors[path] = 'Expected text';
      return '';
    }
    const value = source.trim();
    if (value.length > max) errors[path] = `Up to ${max} characters`;
    else if (required && !value) errors[path] = 'Required';
    return value;
  }

  function object(source: unknown, path: string, keys: string[]): Record<string, unknown> {
    if (!isObject(source)) {
      errors[path || '_'] = 'Expected a group of fields';
      return {};
    }
    const unknown = Object.keys(source).filter((key) => !keys.includes(key));
    if (unknown.length) errors[path ? `${path}._` : '_'] = `Unknown field: ${unknown.join(', ')}`;
    return source;
  }

  function items(source: unknown, path: string, max: number): TextItem[] {
    if (!Array.isArray(source) || source.length > max) {
      errors[path] = `Up to ${max} items`;
      return [];
    }
    return source.map((item, index) => {
      const fields = object(item, `${path}.${index}`, ['title', 'text']);
      return {
        title: text(fields.title, `${path}.${index}.title`, 60, true),
        text: text(fields.text, `${path}.${index}.text`, 240),
      };
    });
  }

  function cents(source: unknown, path: string, nullable: boolean): number | null {
    if (nullable && source === null) return null;
    if (
      typeof source !== 'number' ||
      !Number.isInteger(source) ||
      source < 0 ||
      source > 10_000_000
    ) {
      errors[path] = 'A whole number of cents, 0 or more';
      return 0;
    }
    return source;
  }

  const root = object(input, '', [
    'name',
    'tagline',
    'contactEmail',
    'announcement',
    'seo',
    'hero',
    'story',
    'quote',
    'promises',
    'about',
    'policies',
    'footerNote',
    'shipping',
    'inventory',
    'theme',
  ]);

  const contactEmail = text(root.contactEmail, 'contactEmail', 254);
  if (contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
    errors.contactEmail = 'A valid email address, or empty';
  }

  const seo = object(root.seo, 'seo', ['title', 'description']);
  const hero = object(root.hero, 'hero', [
    'eyebrow',
    'title',
    'subtitle',
    'primaryCta',
    'secondaryCta',
    'highlights',
  ]);
  const story = object(root.story, 'story', ['eyebrow', 'title', 'steps']);
  const quote = object(root.quote, 'quote', ['text', 'attribution']);
  const about = object(root.about, 'about', ['title', 'intro', 'body']);
  const policies = object(root.policies, 'policies', ['shipping', 'care']);
  const shipping = object(root.shipping, 'shipping', ['flatRateCents', 'freeFromCents']);
  const inventory = object(root.inventory, 'inventory', ['lowStockThreshold']);
  const lowStock = inventory.lowStockThreshold;
  const lowStockValid =
    typeof lowStock === 'number' && Number.isInteger(lowStock) && lowStock >= 0 && lowStock <= 1000;
  if (!lowStockValid) errors['inventory.lowStockThreshold'] = 'A whole number from 0 to 1000';
  const theme = object(root.theme, 'theme', ['preset', 'accent', 'displayFont', 'bodyFont']);

  const accent = theme.accent === null || theme.accent === '' ? null : theme.accent;
  if (accent !== null && (typeof accent !== 'string' || !/^#[0-9a-f]{6}$/i.test(accent))) {
    errors['theme.accent'] = 'A colour like #b08d57, or empty for the theme’s own';
  }
  if (!isThemeId(theme.preset)) errors['theme.preset'] = 'Choose a theme';
  if (!isFontId(theme.displayFont)) errors['theme.displayFont'] = 'Choose a font';
  if (!isFontId(theme.bodyFont)) errors['theme.bodyFont'] = 'Choose a font';

  const value: StoreSettings = {
    name: text(root.name, 'name', 60, true),
    tagline: text(root.tagline, 'tagline', 120),
    contactEmail,
    announcement: text(root.announcement, 'announcement', 140),
    seo: {
      title: text(seo.title, 'seo.title', 70),
      description: text(seo.description, 'seo.description', 160),
    },
    hero: {
      eyebrow: text(hero.eyebrow, 'hero.eyebrow', 60),
      title: text(hero.title, 'hero.title', 120, true),
      subtitle: text(hero.subtitle, 'hero.subtitle', 300),
      primaryCta: text(hero.primaryCta, 'hero.primaryCta', 40, true),
      secondaryCta: text(hero.secondaryCta, 'hero.secondaryCta', 40),
      highlights: items(hero.highlights, 'hero.highlights', 3),
    },
    story: {
      eyebrow: text(story.eyebrow, 'story.eyebrow', 60),
      title: text(story.title, 'story.title', 120),
      steps: items(story.steps, 'story.steps', 4),
    },
    quote: {
      text: text(quote.text, 'quote.text', 240),
      attribution: text(quote.attribution, 'quote.attribution', 80),
    },
    promises: items(root.promises, 'promises', 3),
    about: {
      title: text(about.title, 'about.title', 80, true),
      intro: text(about.intro, 'about.intro', 300),
      body: text(about.body, 'about.body', 5000),
    },
    policies: {
      shipping: text(policies.shipping, 'policies.shipping', 1000),
      care: text(policies.care, 'policies.care', 1000),
    },
    footerNote: text(root.footerNote, 'footerNote', 200),
    shipping: {
      flatRateCents: cents(shipping.flatRateCents, 'shipping.flatRateCents', false) ?? 0,
      freeFromCents: cents(shipping.freeFromCents, 'shipping.freeFromCents', true),
    },
    inventory: { lowStockThreshold: lowStockValid ? lowStock : LOW_STOCK_THRESHOLD },
    theme: {
      preset: isThemeId(theme.preset) ? theme.preset : 'atelier',
      accent: typeof accent === 'string' ? accent.toLowerCase() : null,
      displayFont: isFontId(theme.displayFont) ? theme.displayFont : 'serif',
      bodyFont: isFontId(theme.bodyFont) ? theme.bodyFont : 'geometric',
    },
  };

  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value };
}

/**
 * Stored settings over the defaults, so a field added in a later version of the template has a
 * value before anyone edits it. Anything that no longer validates falls back to its default.
 */
export function withDefaults(stored: unknown): StoreSettings {
  if (!isObject(stored)) return DEFAULT_SETTINGS;
  const merged: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  for (const [key, value] of Object.entries(stored)) {
    if (!(key in DEFAULT_SETTINGS)) continue;
    const base = (DEFAULT_SETTINGS as unknown as Record<string, unknown>)[key];
    merged[key] = isObject(base) && isObject(value) ? { ...base, ...value } : value;
  }
  const parsed = parseSettings(merged);
  if (parsed.ok) return parsed.value;
  // Keep what validates, field by top-level field.
  const repaired: Record<string, unknown> = { ...merged };
  for (const path of Object.keys(parsed.errors)) {
    const top = path.split('.')[0];
    if (top && top !== '_' && top in DEFAULT_SETTINGS) {
      repaired[top] = (DEFAULT_SETTINGS as unknown as Record<string, unknown>)[top];
    }
  }
  const second = parseSettings(repaired);
  return second.ok ? second.value : DEFAULT_SETTINGS;
}

/** Shipping for a subtotal (after discounts), by the store's rule. */
export function shippingFor(subtotalCents: number, rule: StoreSettings['shipping']): number {
  if (subtotalCents <= 0) return 0;
  return rule.freeFromCents !== null && subtotalCents >= rule.freeFromCents
    ? 0
    : rule.flatRateCents;
}

/** How much more (cents) earns free shipping; 0 once earned, or when shipping is never free. */
export function freeShippingRemaining(subtotalCents: number, rule: StoreSettings['shipping']) {
  return rule.freeFromCents === null ? 0 : Math.max(0, rule.freeFromCents - subtotalCents);
}
