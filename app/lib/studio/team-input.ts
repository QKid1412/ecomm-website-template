/** Validation for the studio's Team page. Pure; known fields only; errors by field. */

import { isObject, unknownFields, validateEmail, type Parsed } from '../validation';

export interface TeamInput {
  email: string;
}

/** `{ email }` → the address, trimmed and lower-cased (accounts are matched case-insensitively). */
export function parseTeamInput(body: unknown): Parsed<TeamInput> {
  if (!isObject(body)) return { ok: false, errors: { _: 'Expected an email address' } };
  const unknown = unknownFields(body, ['email']);
  if (unknown) return { ok: false, errors: { _: unknown } };
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!email || email.length > 254 || !validateEmail(email)) {
    return { ok: false, errors: { email: 'Enter the email address of an existing account' } };
  }
  return { ok: true, value: { email } };
}
