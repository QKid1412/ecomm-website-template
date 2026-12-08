import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import sharp from 'sharp';

import { MAX_UPLOAD_BYTES, prepareImage } from '../../app/lib/images/prepare';
import { isImageKey, isManagedImage } from '../../app/lib/images/storage';
import { parseCategoryInput } from '../../app/lib/studio/category-input';

const solid = (width: number, height: number, format: 'png' | 'jpeg' | 'webp' = 'png') =>
  sharp({ create: { width, height, channels: 3, background: '#c8a26b' } })
    [format]()
    .toBuffer();

describe('image preparation', () => {
  it('re-encodes a valid image to WebP and keeps its size', async () => {
    const result = await prepareImage(await solid(800, 600, 'jpeg'));
    assert.ok(result.ok);
    assert.equal((await sharp(result.body).metadata()).format, 'webp');
    assert.deepEqual([result.width, result.height], [800, 600]);
  });

  it('scales large photographs down to 2400px on the long side', async () => {
    const result = await prepareImage(await solid(4800, 1200));
    assert.ok(result.ok);
    assert.deepEqual([result.width, result.height], [2400, 600]);
  });

  it('drops camera and location metadata', async () => {
    const withExif = await sharp(await solid(400, 400, 'jpeg'))
      .withExif({ IFD0: { Make: 'Studio Camera', Copyright: 'GPS 51.5,-0.12' } })
      .jpeg()
      .toBuffer();
    assert.ok((await sharp(withExif).metadata()).exif, 'fixture carries EXIF');
    const result = await prepareImage(withExif);
    assert.ok(result.ok);
    assert.equal((await sharp(result.body).metadata()).exif, undefined);
  });

  it('judges the format by the bytes, not the name', async () => {
    const fakes = [
      Buffer.from('<?php echo "hi"; ?>'),
      Buffer.from('%PDF-1.7\n1 0 obj\n'),
      Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"/>'),
      Buffer.from([0x4d, 0x5a, 0x90, 0x00]), // a Windows executable header
    ];
    for (const fake of fakes) {
      const result = await prepareImage(fake);
      assert.equal(result.ok, false, fake.toString('latin1').slice(0, 12));
    }
    const gif = await sharp({
      create: { width: 300, height: 300, channels: 3, background: '#000' },
    })
      .gif()
      .toBuffer();
    assert.equal((await prepareImage(gif)).ok, false, 'GIF is not accepted');
  });

  it('refuses empty, oversized, tiny and enormous images', async () => {
    assert.equal((await prepareImage(Buffer.alloc(0))).ok, false);
    assert.equal((await prepareImage(Buffer.alloc(MAX_UPLOAD_BYTES + 1))).ok, false);
    assert.equal((await prepareImage(await solid(150, 400))).ok, false);
    assert.equal((await prepareImage(await solid(6500, 300))).ok, false);
  });
});

describe('stored image paths', () => {
  const id = '7a2e5f10-0000-4000-8000-000000000001';
  const file = '0e000000-0000-4000-8000-0000000000a1';

  it('manages only this environment’s product and collection files', () => {
    assert.ok(isManagedImage(`/media/development/products/${id}/${file}.webp`));
    assert.ok(isManagedImage(`/media/development/categories/${id}/${file}.webp`));
    for (const other of [
      `/media/production/products/${id}/${file}.webp`, // another environment
      `/media/development/banners/${id}/${file}.webp`, // not a managed role
      `/media/development/products/${id}/../../x.webp`,
      `https://evil.example/media/development/products/${id}/${file}.webp`,
      '/sample/mug-sand.webp', // repository images are never deleted
      '/brand/hero.jpg',
      'not a url',
    ]) {
      assert.equal(isManagedImage(other), false, other);
    }
  });

  it('serves only well-formed keys, from any environment', () => {
    assert.ok(isImageKey(`production/products/${id}/${file}.webp`));
    for (const key of [
      `development/products/${id}/../${file}.webp`,
      `development/products/${id}/${file}.png`,
      '.env.local',
      `../development/products/${id}/${file}.webp`,
    ]) {
      assert.equal(isImageKey(key), false, key);
    }
  });
});

describe('collection input', () => {
  it('accepts a name with optional slug and description', () => {
    assert.deepEqual(parseCategoryInput({ name: ' Rings ', description: '' }), {
      ok: true,
      value: { name: 'Rings', description: '', seoTitle: '', seoDescription: '' },
    });
  });

  it('takes optional search-engine fields within their lengths', () => {
    const ok = parseCategoryInput({
      name: 'Rings',
      seoTitle: ' Silver rings ',
      seoDescription: '',
    });
    assert.ok(ok.ok && ok.value.seoTitle === 'Silver rings');
    const long = parseCategoryInput({ name: 'Rings', seoTitle: 'x'.repeat(71), seoDescription: 5 });
    assert.equal(long.ok, false);
    if (!long.ok) {
      assert.ok(long.errors.seoTitle);
      assert.ok(long.errors.seoDescription);
    }
  });

  it('rejects unknown fields, bad slugs and missing names', () => {
    const result = parseCategoryInput({ name: '', slug: 'Bad Slug', sort_order: 1 });
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.ok(result.errors.name);
      assert.ok(result.errors.slug);
      assert.match(result.errors._, /sort_order/);
    }
  });
});
