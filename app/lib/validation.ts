const matches = (pattern: RegExp) => (value: string) => pattern.test(value);

export const isUuid = (value: unknown): value is string =>
  typeof value === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

export const validateEmail = matches(/^[^\s@]+@[^\s@]+\.[^\s@]+$/);
/** At least ten digits; spaces, dots, dashes and brackets are allowed between them. */
export const validatePhone = (value: string) =>
  /^\+?[\d\s().-]+$/.test(value) && value.replace(/\D/g, '').length >= 10;
/** Letters in any script, with the marks real names use: O'Brien, Jean-Luc, St. John. */
const NAME_OR_PLACE = /^[\p{L}\p{M}][\p{L}\p{M}\s'’.()-]{1,49}$/u;
export const validateName = (value: string) => NAME_OR_PLACE.test(value.trim());
export const validateCity = validateName;
export const validateState = validateName;

export const validateAddress = (address: string) =>
  address.trim().length >= 5 && address.trim().length <= 100;

const POSTAL_CODES: Record<string, RegExp> = {
  US: /^\d{5}(-\d{4})?$/,
  CA: /^[A-Za-z]\d[A-Za-z][ -]?\d[A-Za-z]\d$/,
  GB: /^[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2}$/,
  AU: /^\d{4}$/,
};

/** Countries without a known pattern accept any non-empty value. */
export const validatePostalCode = (value: string, country: string) =>
  Boolean(value) && (POSTAL_CODES[country]?.test(value.toUpperCase()) ?? true);

/* Structured input (studio forms and APIs) ----------------------------------------------------- */

/** Errors by field name; `_` is for the input as a whole. */
export type FieldErrors = Record<string, string>;
export type Parsed<T> = { ok: true; value: T } | { ok: false; errors: FieldErrors };

export const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** "Unknown field: a, b" for keys outside `allowed`, or null: inputs are allow-listed. */
export function unknownFields(body: Record<string, unknown>, allowed: Iterable<string>) {
  const known = new Set(allowed);
  const unknown = Object.keys(body).filter((key) => !known.has(key));
  return unknown.length ? `Unknown field: ${unknown.join(', ')}` : null;
}
