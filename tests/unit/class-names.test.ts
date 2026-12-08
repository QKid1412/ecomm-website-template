import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { cn } from '../../app/lib/utils';

describe('class names', () => {
  it('keeps a theme font size next to a text colour', () => {
    assert.equal(
      cn('text-caption text-muted-foreground', 'font-medium'),
      'text-caption text-muted-foreground font-medium'
    );
    assert.equal(cn('text-body-sm', 'text-foreground'), 'text-body-sm text-foreground');
  });

  it('lets a later size or colour replace an earlier one', () => {
    assert.equal(cn('text-caption', 'text-body-sm'), 'text-body-sm');
    assert.equal(cn('text-h4 text-muted-foreground', 'text-foreground'), 'text-h4 text-foreground');
    assert.equal(cn('text-sm', 'text-price-lg'), 'text-price-lg');
  });
});
