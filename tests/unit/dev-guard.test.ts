/**
 * The test-data guard must refuse production in every combination that does
 * not explicitly and correctly describe a development database.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { developmentDatabaseProblem, neonEndpointId } from '../../app/db/dev-guard';

// Passwordless example URLs: the guard only reads the host.
const PROD =
  'postgresql://example@ep-example-prod-00000000-pooler.c-7.us-east-2.aws.neon.tech/neondb';
const PROD_DIRECT =
  'postgresql://example@ep-example-prod-00000000.c-7.us-east-2.aws.neon.tech/neondb';
const DEV = 'postgresql://example@ep-quiet-dev-12345678-pooler.c-7.us-east-2.aws.neon.tech/neondb';

const env = (overrides: Record<string, string | undefined>) =>
  ({
    NODE_ENV: 'development',
    PRODUCTION_DB_ENDPOINTS: 'ep-other-00000000, ep-example-prod-00000000',
    ...overrides,
  }) as NodeJS.ProcessEnv;

describe('development database guard', () => {
  it('extracts the Neon endpoint id from pooled and direct URLs', () => {
    assert.equal(neonEndpointId(PROD), 'ep-example-prod-00000000');
    assert.equal(neonEndpointId(PROD_DIRECT), 'ep-example-prod-00000000');
    assert.equal(neonEndpointId('not a url'), null);
  });

  it('allows a development branch marked APP_DB_ENV=development', () => {
    assert.equal(
      developmentDatabaseProblem(env({ APP_DB_ENV: 'development', DATABASE_URL: DEV })),
      null
    );
  });

  it('refuses the production endpoint even when the marker is set', () => {
    for (const url of [PROD, PROD_DIRECT]) {
      assert.match(
        developmentDatabaseProblem(env({ APP_DB_ENV: 'development', DATABASE_URL: url }))!,
        /production Neon endpoint/
      );
    }
  });

  it('refuses without the marker, or with any other value', () => {
    for (const marker of [undefined, '', 'production', 'Development', 'true']) {
      assert.ok(developmentDatabaseProblem(env({ APP_DB_ENV: marker, DATABASE_URL: DEV })));
    }
  });

  it('refuses production builds and Vercel production regardless of the rest', () => {
    assert.ok(
      developmentDatabaseProblem(
        env({ NODE_ENV: 'production', APP_DB_ENV: 'development', DATABASE_URL: DEV })
      )
    );
    assert.ok(
      developmentDatabaseProblem(
        env({ VERCEL_ENV: 'production', APP_DB_ENV: 'development', DATABASE_URL: DEV })
      )
    );
  });

  it('refuses a missing or malformed DATABASE_URL', () => {
    assert.ok(developmentDatabaseProblem(env({ APP_DB_ENV: 'development' })));
    assert.ok(developmentDatabaseProblem(env({ APP_DB_ENV: 'development', DATABASE_URL: 'x' })));
  });
});
