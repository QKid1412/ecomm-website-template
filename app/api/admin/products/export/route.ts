import { csvCollections, listCsvProducts } from '@/app/db/queries/studio-csv';
import { route } from '@/app/lib/api';
import { requireAdmin } from '@/app/lib/auth/server';
import { productsToCsv } from '@/app/lib/studio/product-csv';

/** Every product and variant as CSV (one row per variant), for spreadsheets and re-import. */
export const GET = route(async () => {
  await requireAdmin();
  const [list, collections] = await Promise.all([listCsvProducts(), csvCollections()]);
  const date = new Date().toISOString().slice(0, 10);
  return new Response(productsToCsv(list, collections.slugs), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="products-${date}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
});
