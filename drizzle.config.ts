import './app/db/env';

import { defineConfig } from 'drizzle-kit';

// Migrations use the direct (unpooled) connection when there is one; vibe-deploy sets both.
const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) throw new Error('Missing DATABASE_URL (see .env.example)');

export default defineConfig({
  schema: './app/db/schema.ts',
  out: './app/db/migrations',
  dialect: 'postgresql',
  dbCredentials: { url },
  strict: true,
  verbose: true,
});
