import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  directionParam,
  listHref,
  pageParam,
  searchParam,
  searchText,
} from '../../app/lib/studio/list-query';

describe('studio list query', () => {
  it('reads one string per parameter and ignores repeats', () => {
    assert.equal(searchParam({ q: 'ring' }, 'q'), 'ring');
    assert.equal(searchParam({ q: ['a', 'b'] }, 'q'), '');
    assert.equal(searchText({ q: '  ' }), undefined);
    assert.equal(searchText({ q: 'x'.repeat(150) })?.length, 100);
  });

  it('keeps page numbers in range and directions to asc/desc', () => {
    assert.equal(pageParam({}), 1);
    assert.equal(pageParam({ page: '-4' }), 1);
    assert.equal(pageParam({ page: '99999999' }), 10_000);
    assert.equal(pageParam({ page: '3' }), 3);
    assert.equal(directionParam({ dir: 'sideways' }, 'desc'), 'desc');
    assert.equal(directionParam({ dir: 'asc' }, 'desc'), 'asc');
  });

  it('builds links without empty values or page 1, and encodes text', () => {
    assert.equal(
      listHref('/admin/products', { q: undefined, page: 1, sort: '' }),
      '/admin/products'
    );
    assert.equal(
      listHref('/admin/inventory', { q: 'a&b', stock: 'low', page: 2 }),
      '/admin/inventory?q=a%26b&stock=low&page=2'
    );
  });
});
