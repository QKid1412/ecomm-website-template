/**
 * Validation for the studio's product editor. Pure (shared by the API and its tests): known fields
 * only, every value bounded, errors keyed by field so the form can show them in place.
 */

import { PRODUCT_STATUSES } from '../constants';
import type { ProductStatus } from '../types';
import { isUuid } from '../validation';
import { isSlug } from '../variants';

export const MAX_VARIANTS = 100;
export const MAX_STOCK = 100_000;
const MAX_PRICE_CENTS = 10_000_000; // $100,000
const PRICE = /^(\d{1,6})(?:\.(\d{1,2}))?$/;
const SKU = /^[A-Za-z0-9._-]{1,64}$/;

export interface VariantInput {
  /** Present for an existing variant; absent for a new one. */
  id?: string;
  option1: string | null;
  option2: string | null;
  sku: string | null;
  priceCents: number;
  /** Opening stock of a new variant; existing stock changes only through stock adjustments. */
  stock?: number;
  isActive: boolean;
  position: number;
}

export interface ProductInput {
  name: string;
  slug?: string;
  status: ProductStatus;
  description: string;
  seoTitle: string | null;
  seoDescription: string | null;
  categoryId: string | null;
  isFeatured: boolean;
  options: string[];
  variants: VariantInput[];
  /** The product's updated_at when the editor loaded it (updates only). */
  version?: string;
}

export type FieldErrors = Record<string, string>;
export type Parsed<T> = { ok: true; value: T } | { ok: false; errors: FieldErrors };

const PRODUCT_FIELDS = new Set([
  'name',
  'slug',
  'status',
  'description',
  'seo_title',
  'seo_description',
  'category_id',
  'is_featured',
  'options',
  'variants',
  'updated_at',
]);
const VARIANT_FIELDS = new Set(['id', 'option1', 'option2', 'sku', 'price', 'stock', 'is_active']);

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Trimmed text, '' for absent; `null` if the value is present but not a string. */
const text = (value: unknown) =>
  value === undefined || value === null ? '' : typeof value === 'string' ? value.trim() : null;

/** "129.9" or 129.9 → 12990; null unless a positive amount with at most two decimals. */
export function parsePriceCents(value: unknown): number | null {
  const raw = typeof value === 'number' ? String(value) : typeof value === 'string' ? value : '';
  const match = PRICE.exec(raw.trim());
  if (!match) return null;
  const cents = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return cents > 0 && cents <= MAX_PRICE_CENTS ? cents : null;
}

export function parseProductInput(body: unknown, mode: 'create' | 'update'): Parsed<ProductInput> {
  const errors: FieldErrors = {};
  if (!isObject(body)) return { ok: false, errors: { _: 'Expected a product' } };

  const unknown = Object.keys(body).filter((key) => !PRODUCT_FIELDS.has(key));
  if (unknown.length) errors._ = `Unknown field: ${unknown.join(', ')}`;

  const name = text(body.name);
  if (!name || name.length > 120) errors.name = 'A name of up to 120 characters is required';

  let slug: string | undefined;
  if (body.slug !== undefined && body.slug !== '') {
    if (isSlug(body.slug)) slug = body.slug;
    else errors.slug = 'Lowercase letters, numbers and single hyphens only (up to 80)';
  }

  const status = body.status === undefined && mode === 'create' ? 'draft' : body.status;
  if (!PRODUCT_STATUSES.includes(status as ProductStatus)) {
    errors.status = 'Choose draft, active or archived';
  }

  const description = text(body.description);
  if (description === null || description.length > 5000) {
    errors.description = 'Up to 5,000 characters';
  }
  const seoTitle = text(body.seo_title);
  if (seoTitle === null || seoTitle.length > 70) errors.seo_title = 'Up to 70 characters';
  const seoDescription = text(body.seo_description);
  if (seoDescription === null || seoDescription.length > 160) {
    errors.seo_description = 'Up to 160 characters';
  }

  const categoryId = body.category_id === null || body.category_id === '' ? null : body.category_id;
  if (categoryId !== null && categoryId !== undefined && !isUuid(categoryId)) {
    errors.category_id = 'Choose a collection';
  }
  if (status === 'active' && !categoryId)
    errors.category_id = 'A product on sale needs a collection';

  if (body.is_featured !== undefined && typeof body.is_featured !== 'boolean') {
    errors.is_featured = 'Expected yes or no';
  }

  const options: string[] = [];
  if (body.options !== undefined) {
    if (!Array.isArray(body.options) || body.options.length > 2) {
      errors.options = 'At most two options';
    } else {
      for (const raw of body.options) {
        const option = text(raw);
        if (!option || option.length > 30) errors.options = 'Option names are 1–30 characters';
        else if (options.some((o) => o.toLowerCase() === option.toLowerCase())) {
          errors.options = 'Option names must differ';
        } else options.push(option);
      }
    }
  }

  const variants: VariantInput[] = [];
  if (!Array.isArray(body.variants) || body.variants.length === 0) {
    errors.variants = 'At least one variant is required';
  } else if (body.variants.length > MAX_VARIANTS) {
    errors.variants = `At most ${MAX_VARIANTS} variants`;
  } else {
    const combinations = new Set<string>();
    const skus = new Set<string>();
    body.variants.forEach((raw, index) => {
      const at = (field: string) => `variants.${index}.${field}`;
      if (!isObject(raw)) {
        errors[at('_')] = 'Invalid variant';
        return;
      }
      const extra = Object.keys(raw).filter((key) => !VARIANT_FIELDS.has(key));
      if (extra.length) errors[at('_')] = `Unknown field: ${extra.join(', ')}`;

      const id = raw.id === undefined ? undefined : raw.id;
      if (id !== undefined && (!isUuid(id) || mode === 'create')) errors[at('id')] = 'Invalid id';

      const values = [raw.option1, raw.option2].map(text);
      values.forEach((value, option) => {
        if (option < options.length) {
          if (!value || value.length > 40) errors[at(`option${option + 1}`)] = 'Required (1–40)';
        } else if (value) {
          errors[at(`option${option + 1}`)] = 'This product has no such option';
        }
      });
      const key = values.join('\u0000').toLowerCase();
      if (combinations.has(key)) errors[at('option1')] = 'Another variant has the same options';
      combinations.add(key);

      const sku = text(raw.sku);
      if (sku === null || (sku && !SKU.test(sku))) {
        errors[at('sku')] = 'Letters, numbers, dot, dash or underscore (up to 64)';
      } else if (sku && skus.has(sku.toLowerCase())) {
        errors[at('sku')] = 'SKUs must be unique';
      } else if (sku) skus.add(sku.toLowerCase());

      const priceCents = parsePriceCents(raw.price);
      if (priceCents === null) errors[at('price')] = 'A price above $0 with at most two decimals';

      let stock: number | undefined;
      if (raw.stock !== undefined) {
        if (id !== undefined) {
          errors[at('stock')] = 'Change stock with Add or Remove stock';
        } else if (
          typeof raw.stock !== 'number' ||
          !Number.isInteger(raw.stock) ||
          raw.stock < 0 ||
          raw.stock > MAX_STOCK
        ) {
          errors[at('stock')] = `A whole number from 0 to ${MAX_STOCK}`;
        } else stock = raw.stock;
      }

      if (raw.is_active !== undefined && typeof raw.is_active !== 'boolean') {
        errors[at('is_active')] = 'Expected yes or no';
      }

      variants.push({
        ...(id === undefined ? {} : { id: id as string }),
        option1: values[0] || null,
        option2: values[1] || null,
        sku: sku || null,
        priceCents: priceCents ?? 0,
        ...(stock === undefined ? {} : { stock }),
        isActive: raw.is_active !== false,
        position: index,
      });
    });
    if (status === 'active' && !variants.some((variant) => variant.isActive)) {
      errors.variants = 'A product on sale needs at least one active variant';
    }
  }

  let version: string | undefined;
  if (mode === 'update') {
    if (typeof body.updated_at !== 'string' || Number.isNaN(Date.parse(body.updated_at))) {
      errors.updated_at = 'Reload the product and try again';
    } else version = body.updated_at;
  } else if (body.updated_at !== undefined) {
    errors._ = 'Unknown field: updated_at';
  }

  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      name: name as string,
      ...(slug ? { slug } : {}),
      status: status as ProductStatus,
      description: description as string,
      seoTitle: seoTitle || null,
      seoDescription: seoDescription || null,
      categoryId: (categoryId as string | null | undefined) ?? null,
      isFeatured: body.is_featured === true,
      options,
      variants,
      ...(version ? { version } : {}),
    },
  };
}

/**
 * Which statuses a product can move to. Once published, a product never returns to draft: its slug is
 * locked and its page may be linked from orders, emails and search results.
 */
export const STATUS_MOVES: Record<ProductStatus, readonly ProductStatus[]> = {
  draft: ['draft', 'active', 'archived'],
  active: ['active', 'archived'],
  archived: ['archived', 'active'],
};
