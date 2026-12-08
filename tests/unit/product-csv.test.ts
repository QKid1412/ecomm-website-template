import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  type CsvProduct,
  importHandles,
  parseCsv,
  planImport,
  productsToCsv,
  toCsv,
} from '../../app/lib/studio/product-csv';

const COLLECTION = '11111111-1111-4111-8111-111111111111';
const collections = new Map([
  ['living', COLLECTION],
  ['living room', COLLECTION],
]);

const LAMP: CsvProduct = {
  id: '22222222-2222-4222-8222-222222222222',
  slug: 'desk-lamp',
  name: 'Desk Lamp',
  status: 'active',
  description: 'A lamp, "adjustable", for desks',
  seoTitle: '',
  seoDescription: '',
  categoryId: COLLECTION,
  isFeatured: false,
  options: ['Colour'],
  variants: [
    {
      id: '33333333-3333-4333-8333-333333333333',
      option1: 'Black',
      option2: null,
      sku: 'LAMP-BLK',
      priceCents: 4900,
      stock: 5,
      isActive: true,
    },
    {
      id: '44444444-4444-4444-8444-444444444444',
      option1: 'White',
      option2: null,
      sku: 'LAMP-WHT',
      priceCents: 4900,
      stock: 0,
      isActive: true,
    },
  ],
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const plan = (csv: string, existing: CsvProduct[] = []) =>
  planImport(csv, { existing: new Map(existing.map((p) => [p.slug, p])), collections });

const exported = () => productsToCsv([LAMP], new Map([[COLLECTION, 'living']]));

describe('product CSV', () => {
  it('round-trips quotes, commas, line breaks and a byte-order mark', () => {
    const csv = toCsv([
      ['a', 'b'],
      ['say "hi", then', 'two\nlines'],
    ]);
    assert.ok(csv.startsWith('﻿'));
    const parsed = parseCsv(csv);
    assert.ok(parsed.ok);
    assert.deepEqual(parsed.records[1].cells, ['say "hi", then', 'two\nlines']);
    assert.equal(parsed.records[1].line, 2);
  });

  it('exports cells a spreadsheet would run as formulas as text, and reads them back', () => {
    const csv = toCsv([['=HYPERLINK("http://example.test")', '+1', '-2', '@x', 'plain']]);
    assert.doesNotMatch(csv.replace(/^﻿/, ''), /^=|,\+|,-|,@/);
    const parsed = parseCsv(csv);
    assert.ok(parsed.ok);
    assert.deepEqual(parsed.records[0].cells, [
      '=HYPERLINK("http://example.test")',
      '+1',
      '-2',
      '@x',
      'plain',
    ]);
  });

  it('refuses an unclosed quote', () => {
    assert.equal(parseCsv('a,"b\n').ok, false);
  });

  it('an unchanged export imports as unchanged', () => {
    const result = plan(exported(), [LAMP]);
    assert.deepEqual(result.errors, []);
    assert.deepEqual(result.summary, { create: 0, update: 0, unchanged: 1, invalid: 0 });
  });

  it('edits prices and sets stock levels on existing variants', () => {
    const csv = exported().replace('LAMP-BLK,49.00,5', 'LAMP-BLK,52.50,12');
    const [lamp] = plan(csv, [LAMP]).products;
    assert.equal(lamp.action, 'update');
    assert.equal(lamp.input!.variants[0].priceCents, 5250);
    assert.equal(lamp.input!.variants[0].id, LAMP.variants[0].id);
    assert.deepEqual(lamp.stock, [{ variantId: LAMP.variants[0].id, from: 5, to: 12 }]);
    assert.equal(lamp.input!.variants[0].stock, undefined, 'stock moves by adjustment only');
  });

  it('keeps variants the file leaves out and adds new ones', () => {
    const csv = [
      'handle,name,price,option1_value,sku,stock',
      'desk-lamp,Desk Lamp,49,Black,LAMP-BLK,5',
      'desk-lamp,Desk Lamp,55,Brass,LAMP-BRS,3',
    ].join('\n');
    const [lamp] = plan(csv, [LAMP]).products;
    assert.equal(lamp.action, 'update');
    assert.deepEqual(
      lamp.input!.variants.map((v) => [v.option1, v.id ?? 'new', v.stock ?? null]),
      [
        ['Black', LAMP.variants[0].id, null],
        ['White', LAMP.variants[1].id, null],
        ['Brass', 'new', 3],
      ]
    );
  });

  it('creates new products as drafts with opening stock and a collection by name', () => {
    const csv = [
      'handle,name,collection,option1_name,option1_value,price,stock',
      'linen-throw,Linen Throw,Living Room,Colour,Oat,89,4',
      'linen-throw,,,,Clay,89,2',
    ].join('\r\n');
    const [throwBlanket] = plan(csv).products;
    assert.equal(throwBlanket.action, 'create');
    assert.equal(throwBlanket.input!.status, 'draft');
    assert.equal(throwBlanket.input!.slug, 'linen-throw');
    assert.equal(throwBlanket.input!.categoryId, COLLECTION);
    assert.deepEqual(
      throwBlanket.input!.variants.map((v) => [v.option1, v.stock]),
      [
        ['Oat', 4],
        ['Clay', 2],
      ]
    );
  });

  it('reports every problem with its line, and plans nothing for that product', () => {
    const csv = [
      'handle,name,collection,status,price,stock',
      'new-vase,New Vase,Nowhere,active,0,1',
      'Bad Handle,X,,draft,10,1',
      'desk-lamp,Desk Lamp,living,draft,49,x',
    ].join('\n');
    const result = plan(csv, [LAMP]);
    assert.match(result.errors.join(), /Line 3: the handle/);
    const [vase, lamp] = result.products;
    assert.equal(vase.action, 'invalid');
    assert.ok(vase.errors.some((e) => /Line 2: no collection "Nowhere"/.test(e)));
    assert.ok(vase.errors.some((e) => /Line 2: price/.test(e)));
    assert.equal(vase.input, undefined);
    assert.equal(lamp.action, 'invalid');
    assert.ok(lamp.errors.some((e) => /cannot go back to draft/.test(e)));
    assert.ok(lamp.errors.some((e) => /Line 4: stock/.test(e)));
  });

  it('refuses unknown columns, missing required columns and oversized files', () => {
    assert.match(plan('handle,name,price,cost\nx,X,1,1').errors[0], /Unknown column: cost/);
    assert.match(plan('handle,name\nx,X').errors[0], /price column is required/);
    assert.match(plan('x'.repeat(1_000_001)).errors[0], /over 1 MB/);
  });

  it('lists the handles a file names', () => {
    assert.deepEqual(importHandles('name,handle\nA,a-one\nB,a-one\nC,Not A Slug\nD,d'), [
      'a-one',
      'd',
    ]);
  });
});
