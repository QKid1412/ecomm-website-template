import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { checkEnv, formatEnvReport, isTwoDecimalCurrency } from '../../app/lib/env-check';

/** A complete production configuration with obviously fake values. */
const PRODUCTION = {
  DATABASE_URL: 'postgresql://user:secret-db-password@db.example.test/neondb',
  DATABASE_URL_UNPOOLED: 'postgresql://user:secret-db-password@db.example.test/neondb',
  AUTH_SECRET: 'a'.repeat(40),
  OWNER_EMAIL: 'owner@example.test',
  NEXT_PUBLIC_APP_URL: 'https://shop.example.test',
  NEXT_PUBLIC_STORE_CURRENCY: 'EUR',
  STRIPE_SECRET_KEY: 'sk_test_secretvalue123',
  NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: 'pk_test_publicvalue123',
  STRIPE_WEBHOOK_SECRET: 'whsec_secretvalue123',
  R2_ENDPOINT: 'https://r2.example.test',
  R2_ACCESS_KEY_ID: 'r2-id',
  R2_SECRET_ACCESS_KEY: 'r2-secret-value',
  R2_BUCKET_NAME: 'bucket',
  RESEND_API_KEY: 're_secretvalue123',
  RESEND_FROM_EMAIL: 'Shop <hello@example.test>',
};

const names = (problems: { name: string }[]) => problems.map((problem) => problem.name);

describe('environment check', () => {
  it('passes a complete production configuration', () => {
    const report = checkEnv(PRODUCTION, { production: true });
    assert.deepEqual(report.errors, []);
    assert.deepEqual(report.warnings, []);
  });

  it('never prints a value', () => {
    const broken = { ...PRODUCTION, AUTH_SECRET: 'short-secret', STRIPE_WEBHOOK_SECRET: 'nope' };
    const text = formatEnvReport(checkEnv(broken, { production: true }));
    for (const value of [...Object.values(PRODUCTION), 'short-secret', 'nope']) {
      if (value.length > 4 && value !== 'bucket') assert.ok(!text.includes(value), value);
    }
  });

  it('names each missing requirement', () => {
    const report = checkEnv({}, { production: true });
    for (const name of [
      'DATABASE_URL',
      'AUTH_SECRET',
      'NEXT_PUBLIC_APP_URL',
      'STRIPE_SECRET_KEY',
      'NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY',
      'STRIPE_WEBHOOK_SECRET',
    ]) {
      assert.ok(names(report.errors).includes(name), name);
    }
    assert.ok(names(report.errors).some((name) => name.startsWith('R2_ENDPOINT')));
    assert.ok(names(report.errors).some((name) => name.startsWith('RESEND_API_KEY')));
  });

  it('catches mixed Stripe modes, half-set integrations and a plain-http production URL', () => {
    const report = checkEnv(
      {
        ...PRODUCTION,
        NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: 'pk_live_x',
        AUTH_GOOGLE_ID: 'id-only',
        R2_BUCKET_NAME: '',
        NEXT_PUBLIC_APP_URL: 'http://shop.example.test',
      },
      { production: true }
    );
    const found = names(report.errors).join(' | ');
    assert.match(found, /STRIPE_SECRET_KEY, NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY/);
    assert.match(found, /AUTH_GOOGLE_ID, AUTH_GOOGLE_SECRET/);
    assert.match(found, /R2_ENDPOINT/);
    assert.match(found, /NEXT_PUBLIC_APP_URL/);
  });

  it('refuses development-only switches in production', () => {
    const report = checkEnv(
      { ...PRODUCTION, APP_DB_ENV: 'development', RATE_LIMIT_DISABLED: 'true' },
      { production: true }
    );
    assert.ok(names(report.errors).includes('APP_DB_ENV'));
    assert.ok(names(report.warnings).includes('RATE_LIMIT_DISABLED'));
  });

  it('lets development run without email or R2, with a warning', () => {
    const { RESEND_API_KEY, RESEND_FROM_EMAIL, R2_ENDPOINT, ...rest } = PRODUCTION;
    void RESEND_API_KEY;
    void RESEND_FROM_EMAIL;
    void R2_ENDPOINT;
    const development = {
      ...rest,
      R2_ACCESS_KEY_ID: '',
      R2_SECRET_ACCESS_KEY: '',
      R2_BUCKET_NAME: '',
      NEXT_PUBLIC_APP_URL: 'http://localhost:3000',
    };
    const report = checkEnv(development, { production: false });
    assert.deepEqual(report.errors, []);
    assert.ok(names(report.warnings).some((name) => name.startsWith('RESEND_API_KEY')));
    assert.deepEqual(checkEnv({ ...development, LOCAL_MEDIA_DIR: '.media' }).errors, []);
  });

  it('accepts two-decimal currencies only', () => {
    for (const code of ['USD', 'EUR', 'GBP', 'CAD', 'AUD']) assert.ok(isTwoDecimalCurrency(code));
    for (const code of ['JPY', 'KRW', 'KWD', 'usd', 'XYZ', '']) {
      assert.equal(isTwoDecimalCurrency(code), false, code);
    }
  });

  it('wants a way to make the first administrator', () => {
    const { OWNER_EMAIL, ...rest } = PRODUCTION;
    void OWNER_EMAIL;
    assert.ok(names(checkEnv(rest, { production: true }).warnings).includes('OWNER_EMAIL'));
    const withToken = checkEnv(
      { ...rest, OWNER_SETUP_TOKEN: 'x'.repeat(32) },
      { production: true }
    );
    assert.deepEqual(withToken.warnings, []);
    assert.ok(
      names(
        checkEnv({ ...rest, OWNER_SETUP_TOKEN: 'short' }, { production: true }).errors
      ).includes('OWNER_SETUP_TOKEN')
    );
  });
});
