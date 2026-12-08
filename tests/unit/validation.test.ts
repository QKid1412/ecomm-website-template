import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  isObject,
  unknownFields,
  validateCity,
  validateName,
  validatePhone,
} from '../../app/lib/validation';

describe('structured input', () => {
  it('accepts only plain objects', () => {
    assert.equal(isObject({}), true);
    for (const value of [null, [], 'x', 1, undefined]) assert.equal(isObject(value), false);
  });

  it('names every field outside the allow-list, or nothing', () => {
    assert.equal(unknownFields({ a: 1, b: 2 }, ['a', 'b']), null);
    assert.equal(
      unknownFields({ a: 1, role: 'admin', x: 0 }, new Set(['a'])),
      'Unknown field: role, x'
    );
  });
});

describe('shipping fields', () => {
  it('accepts real names and places, in any script', () => {
    for (const name of [
      "O'Brien",
      'Jean-Luc',
      'St. John',
      'Zoë',
      'José María',
      '李华',
      'Ngā Tāngata',
    ])
      assert.equal(validateName(name), true, name);
    for (const name of ['', 'A', '1234', '-Ann', 'x'.repeat(51), '<script>'])
      assert.equal(validateName(name), false, name);
    assert.equal(validateCity('Saint-Jérôme'), true);
  });

  it('accepts phone numbers with common punctuation, and needs ten digits', () => {
    for (const phone of ['+1 (555) 010-1234', '555.010.1234', '+44 20 7946 0958'])
      assert.equal(validatePhone(phone), true, phone);
    for (const phone of ['555-0101', '(555)', 'call me', '+1 555 010 12a4'])
      assert.equal(validatePhone(phone), false, phone);
  });
});
