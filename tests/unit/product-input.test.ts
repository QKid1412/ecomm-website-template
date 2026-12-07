import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  parsePriceCents,
  parseProductInput,
  STATUS_MOVES,
} from '../../app/lib/studio/product-input';

const CATEGORY = '9b1d4c20-0000-4000-8000-000000000001';
const VARIANT = '7b3e5f10-0000-4000-8000-000000000001';
const base = {
  name: 'Gold Chain Necklace',
  status: 'active',
  category_id: CATEGORY,
  variants: [{ price: '99.99', stock: 3 }],
};

const errors = (body: unknown, mode: 'create' | 'update' = 'create') => {
  const result = parseProductInput(body, mode);
  return result.ok ? {} : result.errors;
};

describe('product input', () => {
  it('accepts a minimal piece and fills defaults', () => {
    const result = parseProductInput({ name: '  Ring ', variants: [{ price: 20 }] }, 'create');
    assert.ok(result.ok);
    assert.equal(result.value.name, 'Ring');
    assert.equal(result.value.status, 'draft');
    assert.deepEqual(result.value.variants[0], {
      option1: null,
      option2: null,
      sku: null,
      priceCents: 2000,
      isActive: true,
      position: 0,
    });
  });

  it('rejects unknown fields on the piece and on variants (no mass assignment)', () => {
    assert.match(errors({ ...base, price: 1, imageurl: 'x' })._, /Unknown field: price, imageurl/);
    assert.match(
      errors({ ...base, variants: [{ price: 5, product_id: 'x' }] })['variants.0._'],
      /product_id/
    );
  });

  it('accepts only positive prices with at most two decimals', () => {
    assert.equal(parsePriceCents('129.9'), 12990);
    assert.equal(parsePriceCents(0.5), 50);
    for (const bad of ['0', '-1', '1.999', 'abc', '', null, '1e3', '100000.01']) {
      assert.equal(parsePriceCents(bad), null, String(bad));
    }
    assert.ok(errors({ ...base, variants: [{ price: '-5' }] })['variants.0.price']);
  });

  it('rejects invalid opening stock, and any stock on an existing variant', () => {
    for (const stock of [-1, 1.5, '3', 100_001]) {
      assert.ok(
        errors({ ...base, variants: [{ price: 5, stock }] })['variants.0.stock'],
        String(stock)
      );
    }
    const update = {
      ...base,
      updated_at: new Date().toISOString(),
      variants: [{ id: VARIANT, price: 5, stock: 9 }],
    };
    assert.match(errors(update, 'update')['variants.0.stock'], /Add or Remove stock/);
  });

  it('requires option values that match the option names, with no duplicates', () => {
    const body = {
      ...base,
      options: ['Length'],
      variants: [{ option1: '40 cm', price: 30 }, { option1: '40 CM', price: 35 }, { price: 40 }],
    };
    const result = errors(body);
    assert.match(result['variants.1.option1'], /same options/);
    assert.ok(result['variants.2.option1']);
    assert.ok(errors({ ...base, variants: [{ option1: 'x', price: 1 }] })['variants.0.option1']);
    assert.ok(errors({ ...base, options: ['A', 'a'] }).options);
    assert.ok(errors({ ...base, options: ['A', 'B', 'C'] }).options);
  });

  it('checks slugs and SKUs', () => {
    assert.ok(errors({ ...base, slug: 'Bad Slug' }).slug);
    assert.ok(errors({ ...base, variants: [{ price: 1, sku: 'has space' }] })['variants.0.sku']);
    const twice = {
      ...base,
      options: ['Size'],
      variants: [
        { option1: 'S', sku: 'AB-1', price: 1 },
        { option1: 'M', sku: 'ab-1', price: 1 },
      ],
    };
    assert.match(errors(twice)['variants.1.sku'], /unique/);
  });

  it('needs a collection and an active variant to go on sale', () => {
    assert.ok(errors({ ...base, category_id: null }).category_id);
    assert.ok(errors({ ...base, variants: [{ price: 5, is_active: false }] }).variants);
    assert.ok(parseProductInput({ ...base, status: 'draft', category_id: null }, 'create').ok);
  });

  it('requires the loaded version on update, and refuses ids on create', () => {
    assert.ok(errors(base, 'update').updated_at);
    assert.ok(errors({ ...base, variants: [{ id: VARIANT, price: 5 }] })['variants.0.id']);
  });

  it('never moves a published piece back to draft', () => {
    assert.ok(!STATUS_MOVES.active.includes('draft'));
    assert.ok(!STATUS_MOVES.archived.includes('draft'));
    assert.ok(STATUS_MOVES.archived.includes('active'));
  });
});
