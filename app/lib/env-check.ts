/**
 * Configuration check: which environment variables are missing or wrong, never their values.
 * Pure (an env object in, problems out), shared by `npm run env:check` and the server's startup
 * log (instrumentation.ts). Errors break the store; warnings are worth fixing.
 */

import { isTrustProxy } from './client-ip';

export type Env = Record<string, string | undefined>;

export interface EnvProblem {
  /** The variable (or variables) concerned. */
  name: string;
  message: string;
}

export interface EnvReport {
  production: boolean;
  errors: EnvProblem[];
  warnings: EnvProblem[];
  /** Optional integrations, and whether each is on. */
  integrations: { name: string; enabled: boolean }[];
}

/** Stripe charges these in whole units or thousandths; the store works in cents. */
const NOT_TWO_DECIMAL = new Set(
  'BIF CLP DJF GNF JPY KMF KRW MGA PYG RWF UGX VND VUV XAF XOF XPF BHD JOD KWD OMR TND ISK'.split(
    ' '
  )
);

/** Variables only development and the test tools use; never set them in production. */
export const DEVELOPMENT_ONLY = [
  'APP_DB_ENV',
  'PRODUCTION_DB_ENDPOINTS',
  'TEST_USER_PASSWORD',
  'TEST_ADMIN_PASSWORD',
  'EMAIL_OUTBOX_FILE',
  'RATE_LIMIT_DISABLED',
  'SECURITY_TEST_BASE_URL',
];

const R2 = ['R2_ENDPOINT', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET_NAME'];

const set = (env: Env, name: string) => Boolean(env[name]?.trim());

export function isTwoDecimalCurrency(code: string) {
  if (!/^[A-Z]{3}$/.test(code) || NOT_TWO_DECIMAL.has(code)) return false;
  try {
    new Intl.NumberFormat('en-US', { style: 'currency', currency: code });
    return Intl.supportedValuesOf ? Intl.supportedValuesOf('currency').includes(code) : true;
  } catch {
    return false;
  }
}

export function checkEnv(env: Env, options: { production?: boolean } = {}): EnvReport {
  const production = options.production ?? env.VERCEL_ENV === 'production';
  const errors: EnvProblem[] = [];
  const warnings: EnvProblem[] = [];
  const error = (name: string, message: string) => errors.push({ name, message });
  const warn = (name: string, message: string) => warnings.push({ name, message });
  const need = (name: string, why: string) => {
    if (!set(env, name)) error(name, `Missing: ${why}`);
  };

  // Database
  need('DATABASE_URL', 'the Neon Postgres connection string');
  if (set(env, 'DATABASE_URL') && !/^postgres(ql)?:\/\//.test(env.DATABASE_URL!.trim())) {
    error('DATABASE_URL', 'Expected a postgres:// or postgresql:// connection string');
  }
  if (production && !set(env, 'DATABASE_URL_UNPOOLED')) {
    warn('DATABASE_URL_UNPOOLED', 'Missing: migrations will use the pooled connection');
  }

  // Sign-in
  need('AUTH_SECRET', 'signs sign-in sessions (`npx auth secret` makes one)');
  if (set(env, 'AUTH_SECRET') && env.AUTH_SECRET!.trim().length < 32) {
    error('AUTH_SECRET', 'Too short: use at least 32 random characters');
  }
  const google = set(env, 'AUTH_GOOGLE_ID') || set(env, 'AUTH_GOOGLE_SECRET');
  if (google && !(set(env, 'AUTH_GOOGLE_ID') && set(env, 'AUTH_GOOGLE_SECRET'))) {
    error('AUTH_GOOGLE_ID, AUTH_GOOGLE_SECRET', 'Google sign-in needs both, or neither');
  }

  // Owner
  const ownerEmail = env.OWNER_EMAIL?.trim() ?? '';
  if (ownerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail)) {
    error('OWNER_EMAIL', 'Not an email address');
  }
  const token = env.OWNER_SETUP_TOKEN?.trim() ?? '';
  if (token && token.length < 24) {
    error('OWNER_SETUP_TOKEN', 'Too short: use at least 24 random characters');
  }
  if (!ownerEmail && !token) {
    warn(
      'OWNER_EMAIL',
      'Neither OWNER_EMAIL nor OWNER_SETUP_TOKEN is set: nobody can become the first administrator'
    );
  }

  // Store
  need('NEXT_PUBLIC_APP_URL', "the site's public address, for links and canonical URLs");
  if (set(env, 'NEXT_PUBLIC_APP_URL')) {
    let url: URL | null = null;
    try {
      url = new URL(env.NEXT_PUBLIC_APP_URL!.trim());
    } catch {
      error('NEXT_PUBLIC_APP_URL', 'Not a URL (e.g. https://shop.example.com)');
    }
    if (url && production && url.protocol !== 'https:') {
      error('NEXT_PUBLIC_APP_URL', 'Must be an https:// address in production');
    }
    if (url && (url.pathname !== '/' || url.search || url.hash)) {
      warn('NEXT_PUBLIC_APP_URL', 'Should be the origin only, with no path');
    }
  }
  const currency = (env.NEXT_PUBLIC_STORE_CURRENCY?.trim() || 'USD').toUpperCase();
  if (!isTwoDecimalCurrency(currency)) {
    error(
      'NEXT_PUBLIC_STORE_CURRENCY',
      'Must be the ISO code of a two-decimal currency (USD, EUR, GBP, CAD, AUD …)'
    );
  }

  // Payments
  need('STRIPE_SECRET_KEY', 'the Stripe secret key');
  need('NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY', 'the Stripe publishable key (checkout cannot load)');
  need('STRIPE_WEBHOOK_SECRET', 'the signing secret of the Stripe webhook');
  const secret = env.STRIPE_SECRET_KEY?.trim() ?? '';
  const publishable = env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim() ?? '';
  if (secret && !/^(sk|rk)_(test|live)_/.test(secret)) {
    error('STRIPE_SECRET_KEY', 'Expected a key starting sk_test_, sk_live_ or rk_…');
  }
  if (publishable && !/^pk_(test|live)_/.test(publishable)) {
    error('NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY', 'Expected a key starting pk_test_ or pk_live_');
  }
  const mode = (key: string) => (/_live_/.test(key) ? 'live' : /_test_/.test(key) ? 'test' : null);
  if (
    secret &&
    publishable &&
    mode(secret) &&
    mode(publishable) &&
    mode(secret) !== mode(publishable)
  ) {
    error(
      'STRIPE_SECRET_KEY, NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY',
      'One is a test key and the other a live key'
    );
  }
  if (
    set(env, 'STRIPE_WEBHOOK_SECRET') &&
    !env.STRIPE_WEBHOOK_SECRET!.trim().startsWith('whsec_')
  ) {
    error('STRIPE_WEBHOOK_SECRET', 'Expected a secret starting whsec_');
  }
  if (!production && mode(secret) === 'live') {
    warn('STRIPE_SECRET_KEY', 'A live key outside production: real cards would be charged');
  }

  // Image storage
  const r2Set = R2.filter((name) => set(env, name));
  if (r2Set.length > 0 && r2Set.length < R2.length) {
    error(
      R2.join(', '),
      `Image storage needs all four; missing ${R2.filter((n) => !set(env, n)).join(', ')}`
    );
  }
  const storage = r2Set.length === R2.length || (!production && set(env, 'LOCAL_MEDIA_DIR'));
  if (!storage) {
    (production ? error : warn)(
      R2.join(', '),
      production
        ? 'Missing: image uploads need Cloudflare R2'
        : 'No image storage: set the R2_* variables, or LOCAL_MEDIA_DIR for development'
    );
  }
  if (production && set(env, 'LOCAL_MEDIA_DIR')) {
    warn('LOCAL_MEDIA_DIR', 'Ignored in production (files would not be kept); remove it');
  }

  // Email
  const email = set(env, 'RESEND_API_KEY') && set(env, 'RESEND_FROM_EMAIL');
  if (set(env, 'RESEND_API_KEY') !== set(env, 'RESEND_FROM_EMAIL')) {
    error('RESEND_API_KEY, RESEND_FROM_EMAIL', 'Email needs both, or neither');
  } else if (!email) {
    (production ? error : warn)(
      'RESEND_API_KEY, RESEND_FROM_EMAIL',
      production
        ? 'Missing: order, password-reset and confirmation emails cannot be sent'
        : 'Not set: emails go to EMAIL_OUTBOX_FILE or the terminal'
    );
  }

  // Self-hosting behind proxies
  if (set(env, 'TRUST_PROXY') && !isTrustProxy(env.TRUST_PROXY!)) {
    error('TRUST_PROXY', 'Expected the number of proxies in front of the app (1–10)');
  }

  // Development only
  if (production) {
    for (const name of DEVELOPMENT_ONLY) {
      if (set(env, name)) {
        (name === 'APP_DB_ENV' ? error : warn)(
          name,
          name === 'APP_DB_ENV'
            ? 'Development only: remove it from production (it marks the database as disposable)'
            : 'Development only: remove it from production'
        );
      }
    }
  } else if (set(env, 'APP_DB_ENV') && env.APP_DB_ENV !== 'development') {
    error('APP_DB_ENV', 'Only "development" is meaningful here');
  }

  return {
    production,
    errors,
    warnings,
    integrations: [
      { name: 'Google sign-in', enabled: google },
      { name: 'Image storage (R2)', enabled: r2Set.length === R2.length },
      { name: 'Email (Resend)', enabled: email },
      { name: 'Owner setup token', enabled: Boolean(token) },
    ],
  };
}

/** The report as lines of text: names and messages only. */
export function formatEnvReport(report: EnvReport) {
  const lines = [
    `Configuration check (${report.production ? 'production' : 'development'})`,
    ...report.errors.map((problem) => `  ✖ ${problem.name}: ${problem.message}`),
    ...report.warnings.map((problem) => `  ! ${problem.name}: ${problem.message}`),
    `  Integrations: ${report.integrations.map((i) => `${i.name} ${i.enabled ? 'on' : 'off'}`).join(' · ')}`,
  ];
  if (!report.errors.length && !report.warnings.length)
    lines.splice(1, 0, '  ✔ Everything needed is set');
  return lines.join('\n');
}
