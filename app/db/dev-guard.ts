/**
 * Test-data tools (db:seed-test-users, test:security) run only when APP_DB_ENV=development,
 * this is not a production build or deployment, and DATABASE_URL is not one of the Neon
 * endpoints listed in PRODUCTION_DB_ENDPOINTS (comma-separated endpoint ids, e.g.
 * "ep-cool-name-12345678"). APP_DB_ENV is never read by the running site.
 */

/** "ep-cool-name-12345678-pooler.c-2.us-east-2.aws.neon.tech" → "ep-cool-name-12345678" */
export function neonEndpointId(databaseUrl: string): string | null {
  try {
    return new URL(databaseUrl).hostname.split('.')[0].replace(/-pooler$/, '') || null;
  } catch {
    return null;
  }
}

const productionEndpoints = (env: NodeJS.ProcessEnv) =>
  (env.PRODUCTION_DB_ENDPOINTS ?? '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);

export function developmentDatabaseProblem(env: NodeJS.ProcessEnv = process.env): string | null {
  if (env.NODE_ENV === 'production' || env.VERCEL_ENV === 'production') {
    return 'this is a production environment';
  }
  if (env.APP_DB_ENV !== 'development') {
    return 'APP_DB_ENV is not "development"';
  }
  const endpoint = env.DATABASE_URL ? neonEndpointId(env.DATABASE_URL) : null;
  if (!endpoint) return 'DATABASE_URL is missing or not a valid URL';
  if (productionEndpoints(env).includes(endpoint)) {
    return 'DATABASE_URL points at a production Neon endpoint';
  }
  return null;
}

/** Throws unless the configured database is safe to fill with test data. */
export function assertDevelopmentDatabase(purpose: string, env: NodeJS.ProcessEnv = process.env) {
  const problem = developmentDatabaseProblem(env);
  if (problem) {
    throw new Error(
      `Refusing to ${purpose}: ${problem}. Use a Neon development branch in .env.local ` +
        'with APP_DB_ENV=development (see development-guide.md).'
    );
  }
}
