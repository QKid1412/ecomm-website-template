/**
 * Store settings, themes and discount rules: the pure parts of what the studio configures.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  discountFor,
  normalizeCode,
  UNUSABLE,
  type DiscountRule,
} from '../../app/lib/checkout/discounts';
import {
  DEFAULT_SETTINGS,
  enabledSections,
  HOME_SECTION_TYPES,
  isLinkTarget,
  isSettingsImage,
  parseSettings,
  policyPages,
  withDefaults,
} from '../../app/lib/settings';
import { parseDiscountInput } from '../../app/lib/studio/discount-input';
import {
  contrastRatio,
  hexToHsl,
  hslToHex,
  THEME_IDS,
  THEMES,
  themeTokens,
  themeVariables,
} from '../../app/lib/themes';

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));

describe('store settings', () => {
  it('accepts the defaults as a complete document', () => {
    const parsed = parseSettings(DEFAULT_SETTINGS);
    assert.ok(parsed.ok);
    assert.deepEqual(parsed.ok && parsed.value, DEFAULT_SETTINGS);
  });

  it('trims text and lower-cases the accent colour', () => {
    const input = clone(DEFAULT_SETTINGS);
    input.name = '  Corner Shop  ';
    input.theme.accent = '#AABBCC';
    const parsed = parseSettings(input);
    assert.ok(parsed.ok);
    if (parsed.ok) {
      assert.equal(parsed.value.name, 'Corner Shop');
      assert.equal(parsed.value.theme.accent, '#aabbcc');
    }
  });

  it('takes a whole low-stock level from 0 to 1000, and defaults it for older documents', () => {
    for (const level of [0, 12, 1000]) {
      const input = clone(DEFAULT_SETTINGS);
      input.inventory.lowStockThreshold = level;
      assert.ok(parseSettings(input).ok, String(level));
    }
    for (const level of [-1, 1001, 2.5, '5', null]) {
      const input = clone(DEFAULT_SETTINGS) as unknown as Record<string, any>;
      input.inventory = { lowStockThreshold: level };
      const parsed = parseSettings(input);
      assert.equal(parsed.ok, false, String(level));
      if (!parsed.ok) assert.ok(parsed.errors['inventory.lowStockThreshold']);
    }
    const older = clone(DEFAULT_SETTINGS) as unknown as Record<string, unknown>;
    delete older.inventory;
    assert.equal(withDefaults(older).inventory.lowStockThreshold, 5);
  });

  it('refuses unknown keys at any level, and names each bad field', () => {
    const input = clone(DEFAULT_SETTINGS) as unknown as Record<string, unknown>;
    input.isAdmin = true;
    (input.hero as Record<string, unknown>).script = '<script>';
    const parsed = parseSettings(input);
    assert.equal(parsed.ok, false);
    if (!parsed.ok) {
      assert.match(parsed.errors._, /isAdmin/);
      assert.match(parsed.errors['hero._'], /script/);
    }
  });

  it('validates lengths, required fields, emails, colours, themes, fonts and money', () => {
    const input = clone(DEFAULT_SETTINGS) as unknown as Record<string, any>;
    input.name = '';
    input.tagline = 'x'.repeat(121);
    input.contactEmail = 'not-an-email';
    input.theme = { preset: 'neon', accent: 'red', displayFont: 'comic', bodyFont: 'serif' };
    input.shipping = { flatRateCents: -1, freeFromCents: 1.5 };
    input.promises = [...input.promises, { title: 'Four', text: '' }];
    const parsed = parseSettings(input);
    assert.equal(parsed.ok, false);
    if (!parsed.ok) {
      for (const field of [
        'name',
        'tagline',
        'contactEmail',
        'theme.preset',
        'theme.accent',
        'theme.displayFont',
        'shipping.flatRateCents',
        'shipping.freeFromCents',
        'promises',
      ]) {
        assert.ok(parsed.errors[field], `expected an error for ${field}`);
      }
      assert.equal(parsed.errors['theme.bodyFont'], undefined);
    }
  });

  it('fills fields added later from the defaults, and repairs what no longer validates', () => {
    assert.deepEqual(withDefaults(null), DEFAULT_SETTINGS);
    const stored = { name: 'Corner Shop', hero: { title: 'Hello' }, theme: { preset: 'gone' } };
    const merged = withDefaults(stored);
    assert.equal(merged.name, 'Corner Shop');
    assert.equal(merged.hero.title, 'Hello');
    assert.equal(merged.hero.primaryCta, DEFAULT_SETTINGS.hero.primaryCta);
    assert.deepEqual(merged.theme, DEFAULT_SETTINGS.theme, 'an unknown theme falls back');
  });
});

describe('home page and brand settings', () => {
  it('needs every home-page section exactly once, and keeps a stored order', () => {
    const missing = clone(DEFAULT_SETTINGS);
    missing.home.sections = missing.home.sections.slice(1);
    const parsed = parseSettings(missing);
    assert.equal(parsed.ok, false);
    if (!parsed.ok) assert.ok(parsed.errors['home.sections']);

    const doubled = clone(DEFAULT_SETTINGS);
    doubled.home.sections[1] = { ...doubled.home.sections[0] };
    assert.equal(parseSettings(doubled).ok, false);

    // An older document keeps its order; sections added since are appended, hidden.
    const older = clone(DEFAULT_SETTINGS) as unknown as Record<string, any>;
    older.home.sections = [
      { type: 'promises', enabled: true },
      { type: 'hero', enabled: true },
      { type: 'gone', enabled: true },
    ];
    const merged = withDefaults(older);
    assert.deepEqual(merged.home.sections.slice(0, 2), [
      { type: 'promises', enabled: true },
      { type: 'hero', enabled: true },
    ]);
    assert.equal(merged.home.sections.length, HOME_SECTION_TYPES.length);
    assert.ok(merged.home.sections.slice(2).every((section) => !section.enabled));
    assert.deepEqual(enabledSections(merged), ['promises', 'hero']);
  });

  it('takes only uploaded store images or files in /public', () => {
    for (const good of [
      '/media/development/store/00000000-0000-4000-8000-000000000001/3c1f0a52-0000-4000-8000-000000000001.webp',
      '/images/logo.png',
    ]) {
      assert.ok(isSettingsImage(good), good);
    }
    for (const bad of [
      'https://example.com/logo.png',
      'javascript:alert(1)',
      '//evil.example/logo.png',
      '/images/../secrets.png',
      '/media/development/products/00000000-0000-4000-8000-000000000001/3c1f0a52-0000-4000-8000-000000000001.webp',
      '/logo.php',
    ]) {
      assert.equal(isSettingsImage(bad), false, bad);
    }
    const input = clone(DEFAULT_SETTINGS) as unknown as Record<string, any>;
    input.brand.logo = 'https://example.com/logo.png';
    const parsed = parseSettings(input);
    assert.equal(parsed.ok, false);
    if (!parsed.ok) assert.ok(parsed.errors['brand.logo']);
  });

  it('takes links to this site or https addresses, never scripts or other schemes', () => {
    for (const good of ['/shop', '/collections/new?sort=newest', 'https://example.com/page']) {
      assert.ok(isLinkTarget(good), good);
    }
    for (const bad of [
      'javascript:alert(1)',
      '//evil.example',
      '/\\evil.example',
      'http://example.com',
      'mailto:a@b.co',
      'https://user:pass@example.com',
      'shop',
    ]) {
      assert.equal(isLinkTarget(bad), false, bad);
    }
    const input = clone(DEFAULT_SETTINGS);
    input.hero.primaryHref = 'javascript:alert(1)';
    input.social.instagram = 'http://instagram.com/store';
    const parsed = parseSettings(input);
    assert.equal(parsed.ok, false);
    if (!parsed.ok) {
      assert.ok(parsed.errors['hero.primaryHref']);
      assert.ok(parsed.errors['social.instagram']);
    }
  });

  it('limits chosen products and collections to valid ids, each once', () => {
    const id = '3c1f0a52-0000-4000-8000-000000000001';
    const input = clone(DEFAULT_SETTINGS);
    input.home.featured.productIds = [id, id];
    input.home.collections.categoryIds = ['not-an-id'];
    const parsed = parseSettings(input);
    assert.equal(parsed.ok, false);
    if (!parsed.ok) {
      assert.ok(parsed.errors['home.featured.productIds']);
      assert.ok(parsed.errors['home.collections.categoryIds']);
    }
    input.home.featured.productIds = [id];
    input.home.collections.categoryIds = [];
    assert.ok(parseSettings(input).ok);
  });

  it('publishes only policy pages with text', () => {
    const settings = clone(DEFAULT_SETTINGS);
    assert.deepEqual(policyPages(settings), []);
    settings.policies.privacy = 'We collect only what an order needs.';
    assert.deepEqual(
      policyPages(settings).map((page) => page.slug),
      ['privacy']
    );
  });
});

describe('themes', () => {
  it('derives readable surfaces and text from a light or dark background', () => {
    for (const background of ['#fdf6ec', '#ffffff', '#101418', '#1d2b22']) {
      const { tokens, dark } = themeTokens({ ...DEFAULT_SETTINGS.theme, background });
      assert.equal(dark, background === '#101418' || background === '#1d2b22', background);
      assert.ok(contrastRatio(tokens.foreground, tokens.background) >= 7, background);
      assert.ok(contrastRatio(tokens['muted-foreground'], tokens['surface-muted']) >= 4.5);
    }
  });

  it('refuses mid-toned backgrounds and buttons that vanish into the page', () => {
    const grey = clone(DEFAULT_SETTINGS);
    grey.theme.background = '#808080';
    const parsed = parseSettings(grey);
    assert.equal(parsed.ok, false);
    if (!parsed.ok) assert.ok(parsed.errors['theme.background']);

    const buttons = clone(DEFAULT_SETTINGS);
    buttons.theme.primary = '#f7f1e8';
    const second = parseSettings(buttons);
    assert.equal(second.ok, false);
    if (!second.ok) assert.ok(second.errors['theme.primary']);
  });

  it('sets the button colour, its text colour and the corners', () => {
    const vars = themeVariables({ ...DEFAULT_SETTINGS.theme, primary: '#1d4ed8', radius: 'round' });
    assert.equal(vars['--primary'], hexToHsl('#1d4ed8'));
    assert.equal(vars['--primary-foreground'], '0 0% 100%');
    assert.equal(vars['--radius'], '0.75rem');
    const light = themeVariables({ ...DEFAULT_SETTINGS.theme, primary: '#fde68a' });
    assert.equal(light['--primary-foreground'], '30 8% 8%');
  });

  it('converts HSL triplets back to hex for the colour pickers', () => {
    assert.equal(hslToHex('0 0% 100%'), '#ffffff');
    assert.equal(hslToHex('0 100% 50%'), '#ff0000');
    assert.equal(hslToHex(hexToHsl('#000000')!), '#000000');
  });

  it('keeps every preset readable', () => {
    for (const id of THEME_IDS) {
      const { tokens } = THEMES[id];
      assert.ok(contrastRatio(tokens.foreground, tokens.background) >= 7, id);
      assert.ok(contrastRatio(tokens['primary-foreground'], tokens.primary) >= 4.5, id);
      assert.ok(contrastRatio(tokens['muted-foreground'], tokens.background) >= 4.5, id);
    }
  });

  it('defines every token in every preset', () => {
    const tokens = Object.keys(THEMES.atelier.tokens).sort();
    for (const id of THEME_IDS) {
      assert.deepEqual(Object.keys(THEMES[id].tokens).sort(), tokens, id);
    }
  });

  it('converts hex colours to HSL triplets', () => {
    assert.equal(hexToHsl('#000000'), '0 0% 0%');
    assert.equal(hexToHsl('#ffffff'), '0 0% 100%');
    assert.equal(hexToHsl('#ff0000'), '0 100% 50%');
    assert.equal(hexToHsl('red'), null);
  });

  it('sets the preset, the accent override and the fonts as CSS variables', () => {
    const vars = themeVariables({
      preset: 'minimal',
      accent: '#ff0000',
      primary: null,
      background: null,
      radius: 'theme',
      displayFont: 'neutral',
      bodyFont: 'neutral',
    });
    assert.equal(vars['--background'], THEMES.minimal.tokens.background);
    assert.equal(vars['--gold'], '0 100% 50%');
    assert.equal(vars['--font-display'], 'var(--font-inter)');
    const plain = themeVariables({ ...DEFAULT_SETTINGS.theme });
    assert.equal(plain['--gold'], THEMES.atelier.tokens.gold);
  });
});

describe('discount rules', () => {
  const rule = (overrides: Partial<DiscountRule> = {}): DiscountRule => ({
    id: '3c1f0a52-0000-4000-8000-000000000001',
    code: 'WELCOME10',
    kind: 'percent',
    value: 10,
    minSubtotalCents: 0,
    startsAt: null,
    endsAt: null,
    maxRedemptions: null,
    redemptions: 0,
    reserved: 0,
    isActive: true,
    ...overrides,
  });
  const now = new Date('2026-06-01T12:00:00Z');

  it('normalises codes and refuses anything else', () => {
    assert.equal(normalizeCode(' welcome-10 '), 'WELCOME-10');
    for (const bad of ['', 'ab', 'has space', '-LEADING', 'X'.repeat(33), 42, null]) {
      assert.equal(normalizeCode(bad), null, String(bad));
    }
  });

  it('takes a rounded percentage, or a fixed amount, never more than the subtotal', () => {
    assert.deepEqual(discountFor(rule(), 12345, now), { ok: true, cents: 1235 });
    assert.deepEqual(discountFor(rule({ kind: 'fixed', value: 500 }), 12345, now), {
      ok: true,
      cents: 500,
    });
    assert.deepEqual(discountFor(rule({ kind: 'fixed', value: 5000 }), 3000, now), {
      ok: true,
      cents: 3000,
    });
    assert.deepEqual(discountFor(rule({ value: 100 }), 3000, now), { ok: true, cents: 3000 });
  });

  it('gives one answer for every unusable code', () => {
    for (const unusable of [
      rule({ isActive: false }),
      rule({ startsAt: new Date('2026-07-01') }),
      rule({ endsAt: new Date('2026-05-01') }),
      rule({ endsAt: now }),
      rule({ maxRedemptions: 5, redemptions: 5 }),
      rule({ maxRedemptions: 5, redemptions: 3, reserved: 2 }),
    ]) {
      assert.deepEqual(discountFor(unusable, 10000, now), { ok: false, error: UNUSABLE });
    }
  });

  it('counts checkouts holding the code against its limit', () => {
    assert.ok(discountFor(rule({ maxRedemptions: 5, redemptions: 3, reserved: 1 }), 10000, now).ok);
  });

  it('says when the order is below the minimum', () => {
    const result = discountFor(rule({ minSubtotalCents: 5000 }), 4999, now);
    assert.equal(result.ok, false);
    assert.match(!result.ok ? result.error : '', /at least 50\.00/);
  });
});

describe('discount input', () => {
  const valid = {
    code: 'spring-24',
    kind: 'percent',
    value: 15,
    minSubtotalCents: 0,
    startsAt: '2026-03-01T00:00:00.000Z',
    endsAt: null,
    maxRedemptions: 100,
    isActive: true,
  };

  it('accepts a complete discount and normalises its code', () => {
    const parsed = parseDiscountInput(valid);
    assert.ok(parsed.ok);
    if (parsed.ok) {
      assert.equal(parsed.value.code, 'SPRING-24');
      assert.ok(parsed.value.startsAt instanceof Date);
    }
  });

  it('refuses unknown fields, bad values, and an end before the start', () => {
    const parsed = parseDiscountInput({
      ...valid,
      redemptions: 0,
      value: 150,
      minSubtotalCents: -1,
      maxRedemptions: 0,
      endsAt: '2026-02-01T00:00:00.000Z',
      isActive: 'yes',
    });
    assert.equal(parsed.ok, false);
    if (!parsed.ok) {
      for (const field of [
        '_',
        'value',
        'minSubtotalCents',
        'maxRedemptions',
        'endsAt',
        'isActive',
      ]) {
        assert.ok(parsed.errors[field], field);
      }
    }
    const fixed = parseDiscountInput({ ...valid, kind: 'fixed', value: 0 });
    assert.equal(fixed.ok, false);
    assert.equal(parseDiscountInput({ ...valid, kind: 'bogo' }).ok, false);
  });
});
