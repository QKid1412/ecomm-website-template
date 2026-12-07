import { neon } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-http';

import * as schema from './schema';

/** Server-only (DATABASE_URL is not NEXT_PUBLIC_). Neon HTTP: stateless queries, no pool to exhaust. */
const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error(
    'Missing env.DATABASE_URL — set the Neon connection string in .env.local (see .env.example).'
  );
}

export const db = drizzle(neon(connectionString), { schema });
