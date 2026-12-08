import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, it } from 'node:test';

/**
 * Banners and editorial sections never reuse product photography as decoration: it belongs to the
 * products. A banner may show an image the owner uploaded for it in Settings (the hero and the
 * image-and-text section); shop, collection grids and product pages use product photography.
 */
const BANNER_FILES = [
  'app/components/home/StorySection.tsx',
  'app/components/home/EditorialBand.tsx',
  'app/about/page.tsx',
  'app/auth/layout.tsx',
  'app/collections/[category]/page.tsx',
];

describe('image roles', () => {
  for (const file of BANNER_FILES) {
    it(`${file} uses no product photography`, () => {
      const source = fs.readFileSync(file, 'utf8');
      for (const banned of ['next/image', 'getProductImage', '/products/', 'imageUrl']) {
        assert.ok(!source.includes(banned), `${file} references ${banned}`);
      }
    });
  }

  for (const file of ['app/components/home/Hero.tsx', 'app/components/home/ImageText.tsx']) {
    it(`${file} shows only the image chosen for it in Settings`, () => {
      const source = fs.readFileSync(file, 'utf8');
      for (const banned of ['getProductImage', '/products/', 'imageUrl']) {
        assert.ok(!source.includes(banned), `${file} references ${banned}`);
      }
      const sources = [...source.matchAll(/src=\{([^}]+)\}/g)].map((match) => match[1]);
      assert.ok(sources.length > 0);
      for (const src of sources) assert.match(src, /^(hero|block)\.image$/);
    });
  }

  it('the homepage passes no images into its banners', () => {
    const source = fs.readFileSync('app/page.tsx', 'utf8');
    assert.ok(!/<(Hero|StorySection|EditorialBand)\s[^>]*image/i.test(source));
  });
});
