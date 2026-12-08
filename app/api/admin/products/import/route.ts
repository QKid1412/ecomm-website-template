import { applyImport, csvCollections, listCsvProducts } from '@/app/db/queries/studio-csv';
import { HttpError, route } from '@/app/lib/api';
import { requireAdminWrite } from '@/app/lib/auth/server';
import { MAX_IMPORT_BYTES, importHandles, planImport } from '@/app/lib/studio/product-csv';
import { refreshShop } from '@/app/lib/studio/refresh';

export const maxDuration = 60;

/**
 * Plans a product CSV import (?apply=1 also writes it). The body is the file itself, sent as
 * text/csv — a type a cross-site form cannot send. Apply re-plans from the file and refuses
 * unless every row is valid, so what was previewed is what is written.
 */
export const POST = route(async (request: Request) => {
  const admin = await requireAdminWrite();
  if (!/^text\/csv\b/i.test(request.headers.get('content-type') ?? '')) {
    throw new HttpError(415, 'Send the file as text/csv');
  }
  if (Number(request.headers.get('content-length') ?? 0) > MAX_IMPORT_BYTES) {
    throw new HttpError(413, 'The file is over 1 MB; split it into several');
  }
  const text = await request.text();
  if (text.length > MAX_IMPORT_BYTES) {
    throw new HttpError(413, 'The file is over 1 MB; split it into several');
  }

  const [existing, collections] = await Promise.all([
    listCsvProducts(importHandles(text)),
    csvCollections(),
  ]);
  const plan = planImport(text, {
    existing: new Map(existing.map((product) => [product.slug, product])),
    collections: collections.lookup,
  });
  const preview = {
    errors: plan.errors,
    summary: plan.summary,
    products: plan.products.map(({ handle, name, line, action, errors, stock }) => ({
      handle,
      name,
      line,
      action,
      errors,
      stockChanges: stock.length,
    })),
  };

  if (new URL(request.url).searchParams.get('apply') !== '1')
    return Response.json({ plan: preview });
  if (plan.errors.length || plan.summary.invalid) {
    throw new HttpError(400, 'Fix the problems in the file first', { plan: preview });
  }
  const results = await applyImport(admin, plan);
  if (results.length) refreshShop();
  return Response.json({ plan: preview, results });
});
