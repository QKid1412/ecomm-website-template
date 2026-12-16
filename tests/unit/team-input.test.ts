import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { parseTeamInput } from '../../app/lib/studio/team-input';

describe('team input', () => {
  it('accepts an email, trimmed and lower-cased', () => {
    assert.deepEqual(parseTeamInput({ email: '  Maker@Example.COM ' }), {
      ok: true,
      value: { email: 'maker@example.com' },
    });
  });

  it('refuses a missing or malformed email', () => {
    for (const email of [undefined, '', 'not-an-email', 'a@b', 42, 'a b@example.com']) {
      const parsed = parseTeamInput({ email });
      assert.equal(parsed.ok, false, String(email));
      if (!parsed.ok) assert.ok(parsed.errors.email);
    }
  });

  it('refuses an overlong address', () => {
    assert.equal(parseTeamInput({ email: `${'a'.repeat(250)}@example.com` }).ok, false);
  });

  it('allows only known fields', () => {
    const parsed = parseTeamInput({ email: 'maker@example.com', role: 'admin' });
    assert.equal(parsed.ok, false);
    if (!parsed.ok) assert.match(parsed.errors._, /Unknown field: role/);
  });

  it('refuses a body that is not an object', () => {
    for (const body of [null, 'maker@example.com', ['maker@example.com']]) {
      assert.equal(parseTeamInput(body).ok, false);
    }
  });
});
