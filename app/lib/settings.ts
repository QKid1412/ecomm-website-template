/**
 * The store's settings: its name, brand images, every visitor-facing text, the home page's
 * sections, shipping rules and theme. One validated document, edited in the studio
 * (/admin/settings). Nothing here is secret — the whole document is shown to visitors — so it may
 * be passed to client components.
 *
 * Pure module: shared by the server, the studio form and the tests.
 */

import { LOW_STOCK_THRESHOLD } from './stock';
import { isFontId, isRadiusId, isThemeId, themeProblems, type ThemeChoice } from './themes';

export interface TextItem {
  title: string;
  text: string;
}

export interface Testimonial {
  quote: string;
  name: string;
  /** A short line under the name, e.g. a city or the product bought. */
  detail: string;
}

/** The home page's predefined sections, in the order the store chose. */
export const HOME_SECTIONS = {
  hero: 'Opening banner',
  featured: 'Featured products',
  collections: 'Collections',
  story: 'How we work',
  quote: 'Quote',
  products: 'Latest products',
  imageText: 'Image and text',
  testimonials: 'Testimonials',
  promises: 'Promises',
  newsletter: 'Newsletter sign-up',
} as const;
export type HomeSectionType = keyof typeof HOME_SECTIONS;
export const HOME_SECTION_TYPES = Object.keys(HOME_SECTIONS) as HomeSectionType[];

export interface HomeSection {
  type: HomeSectionType;
  enabled: boolean;
}

/** Social profiles linked from the footer; empty hides each. */
export const SOCIAL_NETWORKS = {
  instagram: 'Instagram',
  facebook: 'Facebook',
  tiktok: 'TikTok',
  pinterest: 'Pinterest',
  youtube: 'YouTube',
} as const;
export type SocialNetwork = keyof typeof SOCIAL_NETWORKS;

/** Pages under /policies/<slug>, each shown (and linked from the footer) when it has text. */
export const POLICY_PAGES = {
  shipping: 'Shipping',
  returns: 'Returns and refunds',
  privacy: 'Privacy policy',
  terms: 'Terms of service',
} as const;
export type PolicySlug = keyof typeof POLICY_PAGES;

export interface StoreSettings {
  name: string;
  tagline: string;
  contactEmail: string;
  /** The strip above the header; empty hides it. */
  announcement: string;
  /** Images uploaded in the studio (/media/…) or files in /public; null uses the defaults. */
  brand: {
    /** Replaces the typeset store name in the header and footer. */
    logo: string | null;
    /** The browser-tab icon; a square image works best. */
    favicon: string | null;
    /** The picture shown when a page without its own image is shared on social media. */
    shareImage: string | null;
  };
  seo: { title: string; description: string };
  hero: {
    eyebrow: string;
    title: string;
    subtitle: string;
    primaryCta: string;
    /** Where the main button leads: a path on this site or an https:// address. */
    primaryHref: string;
    secondaryCta: string;
    secondaryHref: string;
    /** Up to three short points beside the headline. */
    highlights: TextItem[];
    /** A photograph beside the headline; null keeps the banner type-only. */
    image: string | null;
    imageAlt: string;
  };
  home: {
    /** Every section type exactly once; the order is the page's order. */
    sections: HomeSection[];
    /** Chosen products in order; none shows the products marked "featured". */
    featured: { eyebrow: string; title: string; productIds: string[] };
    /** Chosen collections in order; none shows every collection with something on sale. */
    collections: { eyebrow: string; title: string; categoryIds: string[] };
    /** The newest products on sale. */
    products: { eyebrow: string; title: string; count: number };
    imageText: {
      eyebrow: string;
      title: string;
      text: string;
      image: string | null;
      imageAlt: string;
      imageSide: 'left' | 'right';
      ctaLabel: string;
      ctaHref: string;
    };
    testimonials: { eyebrow: string; title: string; items: Testimonial[] };
  };
  /** The "how it's made" section; hidden when there are no steps. */
  story: { eyebrow: string; title: string; steps: TextItem[] };
  /** A pull quote between product sections; hidden when empty. */
  quote: { text: string; attribution: string };
  /** Up to three promises above the footer; hidden when empty. */
  promises: TextItem[];
  newsletter: {
    title: string;
    text: string;
    /** The sign-up form in the footer of every page. */
    inFooter: boolean;
  };
  about: { title: string; intro: string; body: string };
  policies: {
    /** A short summary on product pages and the contact page. */
    shipping: string;
    care: string;
    /** Full policy pages; empty hides each. */
    shippingPage: string;
    returns: string;
    privacy: string;
    terms: string;
  };
  social: Record<SocialNetwork, string>;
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
  /** Emails to the store's contact address. */
  notifications: {
    /** An email for every paid order. */
    newOrders: boolean;
  };
  theme: ThemeChoice;
}

export const DEFAULT_SETTINGS: StoreSettings = {
  name: 'Sample Store',
  tagline: 'Thoughtfully made goods for everyday use',
  contactEmail: '',
  announcement: 'Free shipping on orders from $150',
  brand: { logo: null, favicon: null, shareImage: null },
  seo: { title: '', description: '' },
  hero: {
    eyebrow: 'New season',
    title: 'Well-made things, chosen with care.',
    subtitle:
      'A small catalogue of products we would use ourselves, made in limited runs and shipped with care.',
    primaryCta: 'Shop the collection',
    primaryHref: '/shop',
    secondaryCta: 'About us',
    secondaryHref: '/about',
    highlights: [
      { title: 'Small batches', text: 'Made in limited runs' },
      { title: 'Considered materials', text: 'Chosen to last' },
      { title: 'Easy returns', text: 'Within 30 days' },
    ],
    image: null,
    imageAlt: '',
  },
  home: {
    sections: [
      { type: 'hero', enabled: true },
      { type: 'featured', enabled: true },
      { type: 'story', enabled: true },
      { type: 'collections', enabled: true },
      { type: 'quote', enabled: true },
      { type: 'products', enabled: true },
      { type: 'imageText', enabled: false },
      { type: 'testimonials', enabled: false },
      { type: 'promises', enabled: true },
      { type: 'newsletter', enabled: false },
    ],
    featured: { eyebrow: 'Featured', title: 'Our most-loved products', productIds: [] },
    collections: { eyebrow: 'Collections', title: 'Shop by collection', categoryIds: [] },
    products: { eyebrow: 'Just in', title: 'Recently added', count: 8 },
    imageText: {
      eyebrow: 'Our story',
      title: 'Made to be used every day',
      text: 'Tell visitors what makes your products different: the materials, the people who make them, or why you started.',
      image: null,
      imageAlt: '',
      imageSide: 'left',
      ctaLabel: 'Read more',
      ctaHref: '/about',
    },
    testimonials: {
      eyebrow: 'Kind words',
      title: 'What customers say',
      items: [
        {
          quote: 'Beautifully made and arrived quickly. I will be back.',
          name: 'A happy customer',
          detail: '',
        },
      ],
    },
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
  newsletter: {
    title: 'New arrivals, first',
    text: 'An occasional email when something new arrives. No spam; unsubscribe any time.',
    inFooter: true,
  },
  about: {
    title: 'About us',
    intro: 'A small, independent store.',
    body: 'Tell your story here: who you are, what you make, and why.\n\nEdit this text in the studio under Settings → About.',
  },
  policies: {
    shipping:
      'Free shipping on orders from $150; flat-rate shipping below that. Orders leave within two working days. Unused items can be returned within 30 days.',
    care: 'Care instructions for your products go here.',
    shippingPage: '',
    returns: '',
    privacy: '',
    terms: '',
  },
  social: { instagram: '', facebook: '', tiktok: '', pinterest: '', youtube: '' },
  footerNote: 'An independent store.',
  shipping: { flatRateCents: 800, freeFromCents: 15000 },
  inventory: { lowStockThreshold: LOW_STOCK_THRESHOLD },
  notifications: { newOrders: true },
  theme: {
    preset: 'atelier',
    accent: null,
    primary: null,
    background: null,
    radius: 'theme',
    displayFont: 'serif',
    bodyFont: 'geometric',
  },
};

export type FieldErrors = Record<string, string>;
type Parsed<T> = { ok: true; value: T } | { ok: false; errors: FieldErrors };

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** An image this app stored for the store (Settings uploads). */
const STORE_MEDIA = /^\/media\/[a-z]+\/store\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.webp$/;
/** An image shipped in the repository's /public folder (never another stored image). */
const PUBLIC_IMAGE = /^\/(?!\/|media\/)[A-Za-z0-9/_.-]{1,200}\.(png|jpe?g|webp|avif|svg|ico)$/;

/** Whether `value` may be used as a settings image: uploaded store media or a /public file. */
export const isSettingsImage = (value: string) =>
  STORE_MEDIA.test(value) || (PUBLIC_IMAGE.test(value) && !value.includes('..'));

/** A path on this site ("/shop", "/collections/new?sort=newest") or an https:// address. */
export function isLinkTarget(value: string) {
  if (/^\/(?![/\\])[^\s<>"'`]*$/.test(value)) return true;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch {
    return false;
  }
}

/** Every section type once, in the stored order; types added later are appended, hidden. */
export function normalizeSections(stored: unknown): HomeSection[] {
  const seen = new Set<HomeSectionType>();
  const sections: HomeSection[] = [];
  for (const entry of Array.isArray(stored) ? stored : []) {
    if (!isObject(entry)) continue;
    const type = entry.type as HomeSectionType;
    if (!HOME_SECTION_TYPES.includes(type) || seen.has(type)) continue;
    seen.add(type);
    sections.push({ type, enabled: entry.enabled === true });
  }
  for (const type of HOME_SECTION_TYPES) {
    if (!seen.has(type)) sections.push({ type, enabled: false });
  }
  return sections;
}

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

  function image(source: unknown, path: string): string | null {
    if (source === null || source === '') return null;
    if (typeof source !== 'string' || !isSettingsImage(source)) {
      errors[path] = 'Upload an image, or leave empty';
      return null;
    }
    return source;
  }

  function link(source: unknown, path: string, required = false): string {
    const value = text(source, path, 300, required);
    if (value && !isLinkTarget(value)) {
      errors[path] = 'A path on this site, like /shop, or an https:// address';
    }
    return value;
  }

  function ids(source: unknown, path: string, max: number): string[] {
    if (
      !Array.isArray(source) ||
      source.length > max ||
      !source.every((id) => typeof id === 'string' && UUID.test(id)) ||
      new Set(source).size !== source.length
    ) {
      errors[path] = `Choose up to ${max}, each once`;
      return [];
    }
    return source.map((id: string) => id.toLowerCase());
  }

  function colour(source: unknown, path: string, hint: string): string | null {
    const value = source === null || source === '' ? null : source;
    if (value !== null && (typeof value !== 'string' || !/^#[0-9a-f]{6}$/i.test(value))) {
      errors[path] = `A colour like #b08d57, or empty for ${hint}`;
      return null;
    }
    return typeof value === 'string' ? value.toLowerCase() : null;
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

  function whole(source: unknown, path: string, min: number, max: number, fallback: number) {
    if (typeof source === 'number' && Number.isInteger(source) && source >= min && source <= max) {
      return source;
    }
    errors[path] = `A whole number from ${min} to ${max}`;
    return fallback;
  }

  function flag(source: unknown, path: string): boolean {
    if (typeof source !== 'boolean') errors[path] = 'Expected on or off';
    return source === true;
  }

  const root = object(input, '', [
    'name',
    'tagline',
    'contactEmail',
    'announcement',
    'brand',
    'seo',
    'hero',
    'home',
    'story',
    'quote',
    'promises',
    'newsletter',
    'about',
    'policies',
    'social',
    'footerNote',
    'shipping',
    'inventory',
    'notifications',
    'theme',
  ]);

  const contactEmail = text(root.contactEmail, 'contactEmail', 254);
  if (contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
    errors.contactEmail = 'A valid email address, or empty';
  }

  const brand = object(root.brand, 'brand', ['logo', 'favicon', 'shareImage']);
  const seo = object(root.seo, 'seo', ['title', 'description']);
  const hero = object(root.hero, 'hero', [
    'eyebrow',
    'title',
    'subtitle',
    'primaryCta',
    'primaryHref',
    'secondaryCta',
    'secondaryHref',
    'highlights',
    'image',
    'imageAlt',
  ]);
  const home = object(root.home, 'home', [
    'sections',
    'featured',
    'collections',
    'products',
    'imageText',
    'testimonials',
  ]);
  const featured = object(home.featured, 'home.featured', ['eyebrow', 'title', 'productIds']);
  const collections = object(home.collections, 'home.collections', [
    'eyebrow',
    'title',
    'categoryIds',
  ]);
  const latest = object(home.products, 'home.products', ['eyebrow', 'title', 'count']);
  const imageText = object(home.imageText, 'home.imageText', [
    'eyebrow',
    'title',
    'text',
    'image',
    'imageAlt',
    'imageSide',
    'ctaLabel',
    'ctaHref',
  ]);
  const testimonials = object(home.testimonials, 'home.testimonials', [
    'eyebrow',
    'title',
    'items',
  ]);
  const story = object(root.story, 'story', ['eyebrow', 'title', 'steps']);
  const quote = object(root.quote, 'quote', ['text', 'attribution']);
  const newsletter = object(root.newsletter, 'newsletter', ['title', 'text', 'inFooter']);
  const about = object(root.about, 'about', ['title', 'intro', 'body']);
  const policies = object(root.policies, 'policies', [
    'shipping',
    'care',
    'shippingPage',
    'returns',
    'privacy',
    'terms',
  ]);
  const social = object(root.social, 'social', Object.keys(SOCIAL_NETWORKS));
  const shipping = object(root.shipping, 'shipping', ['flatRateCents', 'freeFromCents']);
  const inventory = object(root.inventory, 'inventory', ['lowStockThreshold']);
  const notifications = object(root.notifications, 'notifications', ['newOrders']);
  const theme = object(root.theme, 'theme', [
    'preset',
    'accent',
    'primary',
    'background',
    'radius',
    'displayFont',
    'bodyFont',
  ]);

  // Sections: every known type exactly once.
  let sections: HomeSection[] = [];
  if (
    !Array.isArray(home.sections) ||
    home.sections.length !== HOME_SECTION_TYPES.length ||
    !home.sections.every(
      (entry) =>
        isObject(entry) &&
        Object.keys(entry).every((key) => key === 'type' || key === 'enabled') &&
        HOME_SECTION_TYPES.includes(entry.type as HomeSectionType) &&
        typeof entry.enabled === 'boolean'
    ) ||
    new Set(home.sections.map((entry) => (entry as HomeSection).type)).size !==
      HOME_SECTION_TYPES.length
  ) {
    errors['home.sections'] = 'List every home-page section once';
  } else {
    sections = home.sections.map((entry) => ({
      type: (entry as HomeSection).type,
      enabled: (entry as HomeSection).enabled,
    }));
  }

  // Testimonials
  let testimonialItems: Testimonial[] = [];
  if (!Array.isArray(testimonials.items) || testimonials.items.length > 6) {
    errors['home.testimonials.items'] = 'Up to 6 testimonials';
  } else {
    testimonialItems = testimonials.items.map((item, index) => {
      const path = `home.testimonials.items.${index}`;
      const fields = object(item, path, ['quote', 'name', 'detail']);
      return {
        quote: text(fields.quote, `${path}.quote`, 400, true),
        name: text(fields.name, `${path}.name`, 80, true),
        detail: text(fields.detail, `${path}.detail`, 80),
      };
    });
  }

  const imageSide = imageText.imageSide === 'right' ? 'right' : 'left';
  if (imageText.imageSide !== 'left' && imageText.imageSide !== 'right') {
    errors['home.imageText.imageSide'] = 'Left or right';
  }

  const socialLinks = {} as Record<SocialNetwork, string>;
  for (const network of Object.keys(SOCIAL_NETWORKS) as SocialNetwork[]) {
    const value = text(social[network], `social.${network}`, 300);
    if (value && !/^https:\/\//.test(value)) {
      errors[`social.${network}`] = 'An https:// address, or empty';
    } else if (value && !isLinkTarget(value)) {
      errors[`social.${network}`] = 'Not a valid address';
    }
    socialLinks[network] = value;
  }

  const lowStock = whole(
    inventory.lowStockThreshold,
    'inventory.lowStockThreshold',
    0,
    1000,
    LOW_STOCK_THRESHOLD
  );

  if (!isThemeId(theme.preset)) errors['theme.preset'] = 'Choose a theme';
  if (!isRadiusId(theme.radius)) errors['theme.radius'] = 'Choose a corner style';
  if (!isFontId(theme.displayFont)) errors['theme.displayFont'] = 'Choose a font';
  if (!isFontId(theme.bodyFont)) errors['theme.bodyFont'] = 'Choose a font';
  const themeValue: ThemeChoice = {
    preset: isThemeId(theme.preset) ? theme.preset : 'atelier',
    accent: colour(theme.accent, 'theme.accent', 'the theme’s own'),
    primary: colour(theme.primary, 'theme.primary', 'the theme’s own'),
    background: colour(theme.background, 'theme.background', 'the theme’s own'),
    radius: isRadiusId(theme.radius) ? theme.radius : 'theme',
    displayFont: isFontId(theme.displayFont) ? theme.displayFont : 'serif',
    bodyFont: isFontId(theme.bodyFont) ? theme.bodyFont : 'geometric',
  };
  for (const [field, problem] of Object.entries(themeProblems(themeValue))) {
    if (!errors[`theme.${field}`]) errors[`theme.${field}`] = problem;
  }

  const value: StoreSettings = {
    name: text(root.name, 'name', 60, true),
    tagline: text(root.tagline, 'tagline', 120),
    contactEmail,
    announcement: text(root.announcement, 'announcement', 140),
    brand: {
      logo: image(brand.logo, 'brand.logo'),
      favicon: image(brand.favicon, 'brand.favicon'),
      shareImage: image(brand.shareImage, 'brand.shareImage'),
    },
    seo: {
      title: text(seo.title, 'seo.title', 70),
      description: text(seo.description, 'seo.description', 160),
    },
    hero: {
      eyebrow: text(hero.eyebrow, 'hero.eyebrow', 60),
      title: text(hero.title, 'hero.title', 120, true),
      subtitle: text(hero.subtitle, 'hero.subtitle', 300),
      primaryCta: text(hero.primaryCta, 'hero.primaryCta', 40, true),
      primaryHref: link(hero.primaryHref, 'hero.primaryHref', true),
      secondaryCta: text(hero.secondaryCta, 'hero.secondaryCta', 40),
      secondaryHref: link(hero.secondaryHref, 'hero.secondaryHref'),
      highlights: items(hero.highlights, 'hero.highlights', 3),
      image: image(hero.image, 'hero.image'),
      imageAlt: text(hero.imageAlt, 'hero.imageAlt', 200),
    },
    home: {
      sections,
      featured: {
        eyebrow: text(featured.eyebrow, 'home.featured.eyebrow', 60),
        title: text(featured.title, 'home.featured.title', 120),
        productIds: ids(featured.productIds, 'home.featured.productIds', 8),
      },
      collections: {
        eyebrow: text(collections.eyebrow, 'home.collections.eyebrow', 60),
        title: text(collections.title, 'home.collections.title', 120),
        categoryIds: ids(collections.categoryIds, 'home.collections.categoryIds', 6),
      },
      products: {
        eyebrow: text(latest.eyebrow, 'home.products.eyebrow', 60),
        title: text(latest.title, 'home.products.title', 120),
        count: whole(latest.count, 'home.products.count', 2, 24, 8),
      },
      imageText: {
        eyebrow: text(imageText.eyebrow, 'home.imageText.eyebrow', 60),
        title: text(imageText.title, 'home.imageText.title', 120),
        text: text(imageText.text, 'home.imageText.text', 1000),
        image: image(imageText.image, 'home.imageText.image'),
        imageAlt: text(imageText.imageAlt, 'home.imageText.imageAlt', 200),
        imageSide,
        ctaLabel: text(imageText.ctaLabel, 'home.imageText.ctaLabel', 40),
        ctaHref: link(imageText.ctaHref, 'home.imageText.ctaHref'),
      },
      testimonials: {
        eyebrow: text(testimonials.eyebrow, 'home.testimonials.eyebrow', 60),
        title: text(testimonials.title, 'home.testimonials.title', 120),
        items: testimonialItems,
      },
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
    newsletter: {
      title: text(newsletter.title, 'newsletter.title', 80, true),
      text: text(newsletter.text, 'newsletter.text', 240),
      inFooter: flag(newsletter.inFooter, 'newsletter.inFooter'),
    },
    about: {
      title: text(about.title, 'about.title', 80, true),
      intro: text(about.intro, 'about.intro', 300),
      body: text(about.body, 'about.body', 5000),
    },
    policies: {
      shipping: text(policies.shipping, 'policies.shipping', 1000),
      care: text(policies.care, 'policies.care', 1000),
      shippingPage: text(policies.shippingPage, 'policies.shippingPage', 20000),
      returns: text(policies.returns, 'policies.returns', 20000),
      privacy: text(policies.privacy, 'policies.privacy', 20000),
      terms: text(policies.terms, 'policies.terms', 20000),
    },
    social: socialLinks,
    footerNote: text(root.footerNote, 'footerNote', 200),
    shipping: {
      flatRateCents: cents(shipping.flatRateCents, 'shipping.flatRateCents', false) ?? 0,
      freeFromCents: cents(shipping.freeFromCents, 'shipping.freeFromCents', true),
    },
    inventory: { lowStockThreshold: lowStock },
    notifications: { newOrders: flag(notifications.newOrders, 'notifications.newOrders') },
    theme: themeValue,
  };

  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value };
}

/** Defaults under stored values, one level of groups deep (lists are taken whole). */
function mergeGroup(base: unknown, stored: unknown): unknown {
  if (!isObject(base) || !isObject(stored)) return stored;
  const merged: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(stored)) {
    if (key in base) merged[key] = mergeGroup(base[key], value);
  }
  return merged;
}

/**
 * Stored settings over the defaults, so a field added in a later version of the template has a
 * value before anyone edits it. Anything that no longer validates falls back to its default.
 */
export function withDefaults(stored: unknown): StoreSettings {
  if (!isObject(stored)) return DEFAULT_SETTINGS;
  const merged = mergeGroup(DEFAULT_SETTINGS, stored) as Record<string, unknown>;
  const home = merged.home as Record<string, unknown>;
  // A stored page from an older version keeps its order; sections added since are appended, off.
  if (isObject(stored.home) && Array.isArray(stored.home.sections)) {
    home.sections = normalizeSections(stored.home.sections);
  }
  const parsed = parseSettings(merged);
  if (parsed.ok) return parsed.value;
  // Keep what validates, field by field: first the second-level group, then the whole group.
  const repaired: Record<string, unknown> = structuredClone(merged);
  for (const path of Object.keys(parsed.errors)) {
    const [top, second] = path.split('.');
    if (!top || top === '_' || !(top in DEFAULT_SETTINGS)) continue;
    const base = (DEFAULT_SETTINGS as unknown as Record<string, Record<string, unknown>>)[top];
    const group = repaired[top];
    if (second && second !== '_' && isObject(group) && isObject(base) && second in base) {
      group[second] = structuredClone(base[second]);
    } else {
      repaired[top] = structuredClone(base);
    }
  }
  const second = parseSettings(repaired);
  if (second.ok) return second.value;
  for (const path of Object.keys(second.errors)) {
    const top = path.split('.')[0];
    if (top && top in DEFAULT_SETTINGS) {
      repaired[top] = (DEFAULT_SETTINGS as unknown as Record<string, unknown>)[top];
    }
  }
  const third = parseSettings(repaired);
  return third.ok ? third.value : DEFAULT_SETTINGS;
}

/** The home page's enabled sections, in order. */
export const enabledSections = (settings: StoreSettings) =>
  settings.home.sections.filter((section) => section.enabled).map((section) => section.type);

/** The policy pages that have text, for links and the sitemap. */
export function policyPages(settings: StoreSettings) {
  const body: Record<PolicySlug, string> = {
    shipping: settings.policies.shippingPage,
    returns: settings.policies.returns,
    privacy: settings.policies.privacy,
    terms: settings.policies.terms,
  };
  return (Object.keys(POLICY_PAGES) as PolicySlug[])
    .filter((slug) => body[slug])
    .map((slug) => ({ slug, title: POLICY_PAGES[slug], body: body[slug] }));
}

/** Every stored image the settings use (so the orphan sweep keeps them). */
export const settingsImages = (settings: StoreSettings) =>
  [
    settings.brand.logo,
    settings.brand.favicon,
    settings.brand.shareImage,
    settings.hero.image,
    settings.home.imageText.image,
  ].filter((url): url is string => Boolean(url));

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
