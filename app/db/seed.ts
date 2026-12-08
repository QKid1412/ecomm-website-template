import './env';

import { neonEndpointId } from './dev-guard';
import { insertSampleCatalogue } from './sample-catalogue';

/**
 * npm run db:seed — the sample catalogue and roles, for a development database. Idempotent: never
 * changes existing rows. Refused against production (a live store would gain demo products); a
 * new production store can load the same catalogue from the studio's overview instead.
 */
async function main() {
  const endpoint = process.env.DATABASE_URL ? neonEndpointId(process.env.DATABASE_URL) : null;
  const production = (process.env.PRODUCTION_DB_ENDPOINTS ?? '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
  if (process.env.VERCEL_ENV === 'production' || (endpoint && production.includes(endpoint))) {
    throw new Error(
      'Refusing to seed a production database. Load the sample catalogue from the studio overview instead.'
    );
  }
  const { collections, products } = await insertSampleCatalogue();
  console.log(`Seeded ${collections} collections, ${products} products.`);
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error('Seed failed:', error instanceof Error ? error.message : error);
    process.exit(1);
  }
);
