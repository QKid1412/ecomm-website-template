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
  const necklace = {
    options: ['Length', 'Metal'],
    variants: [
      variant('a', '40 cm', 'Gold'),
      variant('b', '45 cm', 'Gold'),
      variant('c', '45 cm', 'Silver', false),
    ],
  };

  it('pairs option names with values and labels them', () => {
    assert.deepEqual(variantOptions(necklace.options, necklace.variants[1]), [
      { name: 'Length', value: '45 cm' },
      { name: 'Metal', value: 'Gold' },
    ]);
    assert.equal(describeVariant(necklace, necklace.variants[1]), '45 cm / Gold');
    assert.equal(describeVariant({ options: [] }, variant('x', null, null)), '');
  });

  it('finds only an active variant matching every choice', () => {
    assert.equal(findVariant(necklace, ['45 cm', 'Gold'])?.id, 'b');
    assert.equal(findVariant(necklace, ['45 cm', 'Silver']), null, 'inactive');
    assert.equal(findVariant(necklace, ['45 cm', null]), null, 'incomplete');
  });

  it('has a default variant only for a piece without options', () => {
    const single = { options: [], variants: [variant('only', null, null)] };
    assert.equal(defaultVariant(single)?.id, 'only');
    assert.equal(defaultVariant(necklace), null);
    assert.equal(
      defaultVariant({ options: [], variants: [variant('x', null, null, false)] }),
      null
    );
  });
});

describe('slugs', () => {
  it('makes lowercase ASCII slugs and never an empty one', () => {
    assert.equal(slugify('Élégant  Pearl — Bracelet!'), 'elegant-pearl-bracelet');
    assert.equal(slugify('***'), 'product');
    assert.equal(slugify('a'.repeat(120)).length, 80);
  });

  it('accepts only canonical slugs', () => {
    assert.ok(isSlug('gold-chain-necklace'));
    for (const bad of ['Gold', 'gold--chain', '-gold', 'gold_chain', '', 'a'.repeat(81)]) {
      assert.ok(!isSlug(bad), bad);
    }
  });
});
