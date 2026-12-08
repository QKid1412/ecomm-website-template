import './env';

import fs from 'node:fs';

import { neon } from '@neondatabase/serverless';
import { is } from 'drizzle-orm';
import { getTableConfig, PgTable } from 'drizzle-orm/pg-core';

import * as schema from './schema';
import { seedCategories, seedProducts } from './seed-data';

/** Read-only: migrations applied and the database matches schema.ts; reports the sample catalogue. */
const sql = neon(process.env.DATABASE_URL!);
let failures = 0;

function check(label: string, ok: boolean) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
  if (!ok) failures += 1;
}

async function names(query: Promise<Record<string, unknown>[]>) {
  return new Set((await query).map((row) => String(Object.values(row)[0])));
}

/** Applied migrations, matched to the journal by their timestamp (drizzle's own rule). */
async function reportMigrations() {
  const journal: { entries: { tag: string; when: number }[] } = JSON.parse(
    fs.readFileSync('app/db/migrations/meta/_journal.json', 'utf8')
  );
  const applied = await sql`select created_at from drizzle.__drizzle_migrations`.catch(() => []);
  const appliedAt = new Set(applied.map((row) => Number(row.created_at)));
  for (const entry of journal.entries) {
    check(`migration ${entry.tag}`, appliedAt.has(entry.when));
  }
}

async function main() {
  await reportMigrations();
  const columns = await names(
    sql`select table_name || '.' || column_name from information_schema.columns where table_schema = 'public'`
  );
  const [tables, constraints, indexes] = await Promise.all([
    names(sql`select table_name from information_schema.tables where table_schema = 'public'`),
    names(sql`select conname from pg_constraint where connamespace = 'public'::regnamespace`),
    names(sql`select indexname from pg_indexes where schemaname = 'public'`),
  ]);

  for (const table of Object.values(schema).filter((value) => is(value, PgTable))) {
    const config = getTableConfig(table);
    check(`table ${config.name}`, tables.has(config.name));
    for (const column of config.columns) {
      check(`column ${config.name}.${column.name}`, columns.has(`${config.name}.${column.name}`));
    }
    for (const name of config.uniqueConstraints.map((unique) => unique.getName() ?? '')) {
      check(`unique ${name}`, constraints.has(name));
    }
    for (const column of config.columns.filter((c) => c.isUnique && c.uniqueName)) {
      check(`unique ${column.uniqueName}`, constraints.has(column.uniqueName!));
    }
    for (const index of config.indexes) {
      check(`index ${index.config.name}`, indexes.has(index.config.name!));
    }
    for (const constraint of config.checks) {
      check(`check ${constraint.name}`, constraints.has(constraint.name));
    }
  }

  const productIds = await names(
    sql`select id from products where id = any(${seedProducts.map((p) => p.id)})`
  );
  const categoryIds = await names(
    sql`select id from categories where id = any(${seedCategories.map((c) => c.id)})`
  );
  // The sample catalogue is optional (npm run db:seed) and may since have been replaced.
  console.log(
    `INFO  sample catalogue: ${productIds.size}/${seedProducts.length} products, ` +
      `${categoryIds.size}/${seedCategories.length} collections`
  );

  console.log(failures ? `\n${failures} check(s) failed.` : '\nAll checks passed.');
  process.exit(failures ? 1 : 0);
}

main().catch((error) => {
  console.error('Verification failed to run:', error);
  process.exit(1);
});
