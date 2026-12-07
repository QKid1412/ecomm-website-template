import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, it } from 'node:test';

/**
 * Banners and editorial sections are set in type: product photography belongs to the pieces
 * and must not be reused as decoration. Shop, collection grids and product pages may use it.
 */
const BANNER_FILES = [
  'app/components/home/Hero.tsx',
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

  it('the homepage passes no images into its banners', () => {
    const source = fs.readFileSync('app/page.tsx', 'utf8');
    assert.ok(!/<(Hero|StorySection|EditorialBand)\s[^>]*image/i.test(source));
  });
});
