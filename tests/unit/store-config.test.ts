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
import { DEFAULT_SETTINGS, parseSettings, withDefaults } from '../../app/lib/settings';
import { parseDiscountInput } from '../../app/lib/studio/discount-input';
import { hexToHsl, THEME_IDS, THEMES, themeVariables } from '../../app/lib/themes';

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

describe('themes', () => {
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
    ]) {
      assert.deepEqual(discountFor(unusable, 10000, now), { ok: false, error: UNUSABLE });
    }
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
