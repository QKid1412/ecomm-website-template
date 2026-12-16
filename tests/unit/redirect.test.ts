import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { safeRedirectPath } from '../../app/lib/redirect';

const ORIGIN = 'https://shop.example';

describe('safeRedirectPath', () => {
  it('keeps paths on this site', () => {
    assert.equal(safeRedirectPath('/checkout', ORIGIN), '/checkout');
    assert.equal(safeRedirectPath('/auth/verify?token=abc', ORIGIN), '/auth/verify?token=abc');
    assert.equal(safeRedirectPath('/admin/team#add', ORIGIN), '/admin/team#add');
  });

  it('sends everything that would leave the site to the home page', () => {
    for (const value of [
      '//evil.example',
      '/\\evil.example',
      '/\\/evil.example',
      '/\t/evil.example',
      '/%09/evil.example'.replace('%09', '\t'),
      '/\n/evil.example',
      'https://evil.example/',
      'javascript:alert(1)',
      'evil.example',
      '',
      null,
      undefined,
    ]) {
      assert.equal(safeRedirectPath(value, ORIGIN), '/', String(value));
    }
  });
});
