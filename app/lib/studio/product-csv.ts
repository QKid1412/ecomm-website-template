/**
 * Product CSV export and import: one row per variant, product fields on every row (the first row
 * of each handle is the one read back). Pure, for the API and its tests.
 *
 * Import never bypasses the product editor's rules: each product is built into the same body the
 * editor sends and checked by parseProductInput. Stock is a target level; the caller applies the
 * difference as a logged stock adjustment. Images are not part of the file (upload them in the
 * studio), and products are never deleted by an import.
 */

import type { ProductStatus } from '../types';
import { isSlug } from '../variants';

import { STATUS_MOVES, parseProductInput, type ProductInput } from './product-input';

export const CSV_COLUMNS = [
  'handle',
  'name',
  'status',
  'collection',
  'featured',
  'description',
  'seo_title',
  'seo_description',
  'option1_name',
  'option2_name',
  'option1_value',
  'option2_value',
  'sku',
  'price',
  'stock',
  'variant_active',
] as const;
type Column = (typeof CSV_COLUMNS)[number];

export const MAX_IMPORT_BYTES = 1_000_000;
export const MAX_IMPORT_ROWS = 2000;
/** Products created or changed by one file; larger catalogues import in several files. */
export const MAX_IMPORT_CHANGES = 100;

/* CSV text ------------------------------------------------------------------------------------ */

/** Spreadsheets run a cell starting with one of these as a formula; such cells are exported quoted. */
const FORMULA = /^[=+\-@\t\r]/;

function cell(value: string) {
  const safe = FORMULA.test(value) ? `'${value}` : value;
  return /[",\r\n]|^\s|\s$/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** RFC 4180 text with a byte-order mark, so spreadsheet apps read it as UTF-8. */
export function toCsv(rows: string[][]) {
  return `﻿${rows.map((row) => row.map(cell).join(',')).join('\r\n')}\r\n`;
}

export interface CsvRecord {
  /** The line the record starts on (the header is line 1). */
  line: number;
  cells: string[];
}

/** RFC 4180 records; a cell exported as `'=…` comes back as `=…`. */
export function parseCsv(
  text: string
): { ok: true; records: CsvRecord[] } | { ok: false; error: string } {
  const source = text.replace(/^﻿/, '');
  const records: CsvRecord[] = [];
  let cells: string[] = [];
  let value = '';
  let quoted = false;
  let line = 1;
  let start = 1;

  const endCell = () => {
    cells.push(/^'[=+\-@\t\r]/.test(value) ? value.slice(1) : value);
    value = '';
  };
  const endRecord = () => {
    endCell();
    if (cells.some((c) => c.trim() !== '')) records.push({ line: start, cells });
    cells = [];
  };

  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (quoted) {
      if (char === '"') {
        if (source[i + 1] === '"') {
          value += '"';
          i++;
        } else quoted = false;
      } else {
        if (char === '\n') line++;
        value += char;
      }
      continue;
    }
    if (char === '"' && value === '') quoted = true;
    else if (char === ',') endCell();
    else if (char === '\r' || char === '\n') {
      if (char === '\r' && source[i + 1] === '\n') i++;
      endRecord();
      line++;
      start = line;
    } else value += char;
  }
  if (quoted)
    return { ok: false, error: `A quoted value starting on line ${start} is never closed` };
  if (value !== '' || cells.length) endRecord();
  return { ok: true, records };
}

/* Export -------------------------------------------------------------------------------------- */

export interface CsvVariant {
  id: string;
  option1: string | null;
  option2: string | null;
  sku: string | null;
  priceCents: number;
  stock: number;
  isActive: boolean;
}

export interface CsvProduct {
  id: string;
  slug: string;
  name: string;
  status: ProductStatus;
  description: string;
  seoTitle: string;
  seoDescription: string;
  categoryId: string | null;
  isFeatured: boolean;
  options: string[];
  variants: CsvVariant[];
  updatedAt: string;
}

const money = (cents: number) =>
  `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, '0')}`;
const yesNo = (value: boolean) => (value ? 'yes' : 'no');

export function productsToCsv(list: CsvProduct[], collectionSlugs: Map<string, string>) {
  const rows: string[][] = [[...CSV_COLUMNS]];
  for (const product of list) {
    for (const variant of product.variants) {
      rows.push([
        product.slug,
        product.name,
        product.status,
        product.categoryId ? (collectionSlugs.get(product.categoryId) ?? '') : '',
        yesNo(product.isFeatured),
        product.description,
        product.seoTitle,
        product.seoDescription,
        product.options[0] ?? '',
        product.options[1] ?? '',
        variant.option1 ?? '',
        variant.option2 ?? '',
        variant.sku ?? '',
        money(variant.priceCents),
        String(variant.stock),
        yesNo(variant.isActive),
      ]);
    }
  }
  return toCsv(rows);
}

/* Import -------------------------------------------------------------------------------------- */

export interface StockTarget {
  variantId: string;
  from: number;
  to: number;
}

export interface PlannedProduct {
  handle: string;
  name: string;
  line: number;
  action: 'create' | 'update' | 'unchanged' | 'invalid';
  errors: string[];
  /** For create and update: the validated product, as the editor would send it. */
  input?: ProductInput;
  productId?: string;
  stock: StockTarget[];
}

export interface ImportPlan {
  errors: string[];
  products: PlannedProduct[];
  summary: { create: number; update: number; unchanged: number; invalid: number };
}

export interface ImportContext {
  /** Existing products by slug (only those named in the file are needed). */
  existing: Map<string, CsvProduct>;
  /** Collections by slug and by lower-case name. */
  collections: Map<string, string>;
}

const FIELD_NAMES: Record<string, string> = {
  name: 'name',
  status: 'status',
  description: 'description',
  seo_title: 'seo_title',
  seo_description: 'seo_description',
  category_id: 'collection',
  is_featured: 'featured',
  options: 'option names',
  variants: 'variants',
  updated_at: 'product',
  option1: 'option1_value',
  option2: 'option2_value',
  sku: 'sku',
  price: 'price',
  stock: 'stock',
  is_active: 'variant_active',
  _: 'row',
};

function flag(value: string): boolean | string {
  const v = value.trim().toLowerCase();
  if (['yes', 'true', '1', 'y'].includes(v)) return true;
  if (['no', 'false', '0', 'n'].includes(v)) return false;
  return value;
}

function count(value: string): number | string {
  return /^\d{1,6}$/.test(value.trim()) ? Number(value.trim()) : value;
}

/** Plans an import: what each product would become, with every problem found. Writes nothing. */
export function planImport(text: string, context: ImportContext): ImportPlan {
  const empty = { create: 0, update: 0, unchanged: 0, invalid: 0 };
  const fail = (error: string): ImportPlan => ({ errors: [error], products: [], summary: empty });

  if (text.length > MAX_IMPORT_BYTES) return fail('The file is over 1 MB; split it into several');
  const parsed = parseCsv(text);
  if (!parsed.ok) return fail(parsed.error);
  const [header, ...records] = parsed.records;
  if (!header) return fail('The file is empty');
  if (records.length === 0) return fail('The file has a header but no products');
  if (records.length > MAX_IMPORT_ROWS) {
    return fail(`At most ${MAX_IMPORT_ROWS} rows per file; split it into several`);
  }

  const columns = header.cells.map((name) => name.trim().toLowerCase());
  const unknown = columns.filter((name) => !(CSV_COLUMNS as readonly string[]).includes(name));
  if (unknown.length) return fail(`Unknown column: ${unknown.join(', ')}`);
  if (new Set(columns).size !== columns.length) return fail('A column appears twice');
  for (const required of ['handle', 'name', 'price'] as const) {
    if (!columns.includes(required)) return fail(`The ${required} column is required`);
  }
  const has = (column: Column) => columns.includes(column);
  const read = (record: CsvRecord, column: Column) => {
    const index = columns.indexOf(column);
    return index === -1 ? '' : (record.cells[index] ?? '').trim();
  };

  const groups = new Map<string, CsvRecord[]>();
  const errors: string[] = [];
  for (const record of records) {
    if (record.cells.length > columns.length) {
      errors.push(`Line ${record.line}: more values than columns`);
      continue;
    }
    const handle = read(record, 'handle');
    if (!isSlug(handle)) {
      errors.push(`Line ${record.line}: the handle must be lowercase letters, numbers and hyphens`);
      continue;
    }
    groups.set(handle, [...(groups.get(handle) ?? []), record]);
  }

  const products: PlannedProduct[] = [];
  for (const [handle, rows] of groups) {
    const first = rows[0];
    const existing = context.existing.get(handle);
    const problems: string[] = [];

    const product = (column: Column, current: string) =>
      has(column) ? read(first, column) : current;
    let categoryId: string | null = existing?.categoryId ?? null;
    if (has('collection')) {
      const value = read(first, 'collection');
      categoryId = value ? (context.collections.get(value.toLowerCase()) ?? null) : null;
      if (value && !categoryId) {
        problems.push(
          `Line ${first.line}: no collection "${value}" — create it in the studio first`
        );
      }
    }
    const options = [
      product('option1_name', existing?.options[0] ?? ''),
      product('option2_name', existing?.options[1] ?? ''),
    ].filter(Boolean);
    const featured = has('featured')
      ? read(first, 'featured') === ''
        ? false
        : flag(read(first, 'featured'))
      : (existing?.isFeatured ?? false);
    const status = product('status', existing?.status ?? 'draft') || (existing?.status ?? 'draft');

    // Each row is a variant: an existing one (same SKU, else same options) or a new one.
    const unmatched = new Map((existing?.variants ?? []).map((variant) => [variant.id, variant]));
    const updated = new Map<string, Record<string, unknown>>();
    const added: Record<string, unknown>[] = [];
    const stock: StockTarget[] = [];
    const lines: number[] = [];
    const matchedLines = new Map<string, number>();
    for (const row of rows) {
      const sku = read(row, 'sku');
      const o1 = read(row, 'option1_value');
      const o2 = read(row, 'option2_value');
      const same = (a: string | null, b: string) => (a ?? '').toLowerCase() === b.toLowerCase();
      const match =
        [...unmatched.values()].find(
          (variant) => sku && variant.sku?.toLowerCase() === sku.toLowerCase()
        ) ??
        [...unmatched.values()].find(
          (variant) => same(variant.option1, o1) && same(variant.option2, o2)
        );
      const active =
        has('variant_active') && read(row, 'variant_active') !== ''
          ? flag(read(row, 'variant_active'))
          : undefined;
      const stockValue =
        has('stock') && read(row, 'stock') !== '' ? count(read(row, 'stock')) : undefined;

      if (match) {
        unmatched.delete(match.id);
        matchedLines.set(match.id, row.line);
        updated.set(match.id, {
          id: match.id,
          option1: has('option1_value') ? o1 || null : match.option1,
          option2: has('option2_value') ? o2 || null : match.option2,
          sku: has('sku') ? sku || null : match.sku,
          price: read(row, 'price'),
          is_active: active ?? match.isActive,
        });
        if (stockValue !== undefined) {
          if (typeof stockValue !== 'number' || stockValue > 100_000) {
            problems.push(`Line ${row.line}: stock must be a whole number from 0 to 100000`);
          } else if (stockValue !== match.stock) {
            stock.push({ variantId: match.id, from: match.stock, to: stockValue });
          }
        }
      } else {
        lines.push(row.line);
        added.push({
          option1: o1 || null,
          option2: o2 || null,
          sku: sku || null,
          price: read(row, 'price'),
          stock: stockValue ?? 0,
          ...(active === undefined ? {} : { is_active: active }),
        });
      }
    }
    // Every existing variant is sent (the editor's rule); those not in the file stay as they are.
    const keptVariants = (existing?.variants ?? []).map(
      (variant) =>
        updated.get(variant.id) ?? {
          id: variant.id,
          option1: variant.option1,
          option2: variant.option2,
          sku: variant.sku,
          price: money(variant.priceCents),
          is_active: variant.isActive,
        }
    );
    // The file line of each variant sent, to place its errors.
    const variantLines = [
      ...(existing?.variants ?? []).map((variant) => matchedLines.get(variant.id) ?? first.line),
      ...lines,
    ];

    const body = {
      name: product('name', existing?.name ?? ''),
      status,
      description: product('description', existing?.description ?? ''),
      seo_title: product('seo_title', existing?.seoTitle ?? ''),
      seo_description: product('seo_description', existing?.seoDescription ?? ''),
      category_id: categoryId,
      is_featured: featured,
      options,
      variants: [...keptVariants, ...added],
      ...(existing ? { updated_at: existing.updatedAt } : { slug: handle }),
    };
    const result = parseProductInput(body, existing ? 'update' : 'create');
    if (!result.ok) {
      for (const [path, message] of Object.entries(result.errors)) {
        const [field, index, sub] = path.split('.');
        if (field === 'variants' && index !== undefined && sub !== undefined) {
          const line = variantLines[Number(index)] ?? first.line;
          problems.push(`Line ${line}: ${FIELD_NAMES[sub] ?? sub} — ${message}`);
        } else {
          problems.push(`Line ${first.line}: ${FIELD_NAMES[field] ?? field} — ${message}`);
        }
      }
    }
    if (existing && !STATUS_MOVES[existing.status].includes(status as ProductStatus)) {
      problems.push(`Line ${first.line}: status — a published product cannot go back to draft`);
    }

    const planned: PlannedProduct = {
      handle,
      name: body.name || handle,
      line: first.line,
      action: 'invalid',
      errors: [...new Set(problems)],
      stock,
    };
    if (planned.errors.length === 0 && result.ok) {
      planned.input = result.value;
      if (!existing) planned.action = 'create';
      else {
        planned.productId = existing.id;
        planned.action =
          sameProduct(existing, result.value) && stock.length === 0 ? 'unchanged' : 'update';
      }
    }
    products.push(planned);
  }

  const summary = { ...empty };
  for (const planned of products) summary[planned.action]++;
  if (summary.create + summary.update > MAX_IMPORT_CHANGES) {
    errors.push(
      `This file would create or change ${summary.create + summary.update} products; at most ${MAX_IMPORT_CHANGES} per file — split it into several`
    );
  }
  return { errors, products, summary };
}

/** Whether a validated input would leave the product exactly as it is. */
function sameProduct(existing: CsvProduct, input: ProductInput) {
  const before = {
    name: existing.name,
    status: existing.status,
    description: existing.description,
    seoTitle: existing.seoTitle || null,
    seoDescription: existing.seoDescription || null,
    categoryId: existing.categoryId,
    isFeatured: existing.isFeatured,
    options: existing.options,
    variants: existing.variants.map((variant) => [
      variant.id,
      variant.option1,
      variant.option2,
      variant.sku,
      variant.priceCents,
      variant.isActive,
    ]),
  };
  const after = {
    name: input.name,
    status: input.status,
    description: input.description,
    seoTitle: input.seoTitle,
    seoDescription: input.seoDescription,
    categoryId: input.categoryId,
    isFeatured: input.isFeatured,
    options: input.options,
    variants: input.variants.map((variant) => [
      variant.id ?? null,
      variant.option1,
      variant.option2,
      variant.sku,
      variant.priceCents,
      variant.isActive,
    ]),
  };
  return JSON.stringify(before) === JSON.stringify(after);
}

/** The product handles a file names, to load just those products before planning. */
export function importHandles(text: string): string[] {
  const parsed = parseCsv(text.slice(0, MAX_IMPORT_BYTES + 1));
  if (!parsed.ok || parsed.records.length === 0) return [];
  const index = parsed.records[0].cells.findIndex((name) => name.trim().toLowerCase() === 'handle');
  if (index === -1) return [];
  const handles = parsed.records
    .slice(1, MAX_IMPORT_ROWS + 1)
    .map((record) => (record.cells[index] ?? '').trim())
    .filter((handle) => isSlug(handle));
  return [...new Set(handles)];
}
