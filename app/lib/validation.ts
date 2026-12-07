const matches = (pattern: RegExp) => (value: string) => pattern.test(value);

export const isUuid = (value: unknown): value is string =>
  typeof value === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

export const validateEmail = matches(/^[^\s@]+@[^\s@]+\.[^\s@]+$/);
export const validatePhone = matches(/^\+?[\d\s-]{10,}$/);
export const validateName = matches(/^[a-zA-Z\s'-]{2,50}$/);
export const validateCity = matches(/^[a-zA-Z\s'-]{2,50}$/);
export const validateState = matches(/^[a-zA-Z\s]{2,50}$/);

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
