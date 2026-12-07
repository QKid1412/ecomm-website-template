/** Validation for the studio's collection editor. Pure; known fields only; errors by field. */

import { isSlug } from '../variants';
import type { FieldErrors, Parsed } from './product-input';

export interface CategoryInput {
  name: string;
  slug?: string;
  description: string;
}

const FIELDS = new Set(['name', 'slug', 'description']);

export function parseCategoryInput(body: unknown): Parsed<CategoryInput> {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return { ok: false, errors: { _: 'Expected a collection' } };
  }
  const input = body as Record<string, unknown>;
  const errors: FieldErrors = {};
  const unknown = Object.keys(input).filter((key) => !FIELDS.has(key));
  if (unknown.length) errors._ = `Unknown field: ${unknown.join(', ')}`;

  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (!name || name.length > 80) errors.name = 'A name of up to 80 characters is required';

  let slug: string | undefined;
  if (input.slug !== undefined && input.slug !== '') {
    if (isSlug(input.slug)) slug = input.slug;
    else errors.slug = 'Lowercase letters, numbers and single hyphens only (up to 80)';
  }

  const description =
    input.description === undefined || input.description === null
      ? ''
      : typeof input.description === 'string'
        ? input.description.trim()
        : null;
  if (description === null || description.length > 500) errors.description = 'Up to 500 characters';

  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { name, ...(slug ? { slug } : {}), description: description ?? '' } };
}
