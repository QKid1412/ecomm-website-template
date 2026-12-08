import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { ProductVariant } from '../../app/lib/types';
import {
  defaultVariant,
  describeVariant,
  findVariant,
  isSlug,
  slugify,
  variantOptions,
} from '../../app/lib/variants';

const variant = (id: string, option1: string | null, option2: string | null, active = true) =>
  ({ id, option1, option2, sku: null, price: 10, stock: 1, is_active: active }) as ProductVariant;

describe('variants', () => {
  const throwBlanket = {
    options: ['Size', 'Colour'],
    variants: [
      variant('a', '110 cm', 'Oat'),
      variant('b', '130 cm', 'Oat'),
      variant('c', '130 cm', 'Grey', false),
    ],
  };

  it('pairs option names with values and labels them', () => {
    assert.deepEqual(variantOptions(throwBlanket.options, throwBlanket.variants[1]), [
      { name: 'Size', value: '130 cm' },
      { name: 'Colour', value: 'Oat' },
    ]);
    assert.equal(describeVariant(throwBlanket, throwBlanket.variants[1]), '130 cm / Oat');
    assert.equal(describeVariant({ options: [] }, variant('x', null, null)), '');
  });

  it('finds only an active variant matching every choice', () => {
    assert.equal(findVariant(throwBlanket, ['130 cm', 'Oat'])?.id, 'b');
    assert.equal(findVariant(throwBlanket, ['130 cm', 'Grey']), null, 'inactive');
    assert.equal(findVariant(throwBlanket, ['130 cm', null]), null, 'incomplete');
  });

  it('has a default variant only for a piece without options', () => {
    const single = { options: [], variants: [variant('only', null, null)] };
    assert.equal(defaultVariant(single)?.id, 'only');
    assert.equal(defaultVariant(throwBlanket), null);
    assert.equal(
      defaultVariant({ options: [], variants: [variant('x', null, null, false)] }),
      null
    );
  });
});

describe('slugs', () => {
  it('makes lowercase ASCII slugs and never an empty one', () => {
    assert.equal(slugify('Élégant  Linen — Throw!'), 'elegant-linen-throw');
    assert.equal(slugify('***'), 'product');
    assert.equal(slugify('a'.repeat(120)).length, 80);
  });

  it('accepts only canonical slugs', () => {
    assert.ok(isSlug('linen-throw'));
    for (const bad of ['Linen', 'linen--throw', '-linen', 'linen_throw', '', 'a'.repeat(81)]) {
      assert.ok(!isSlug(bad), bad);
    }
  });
});
