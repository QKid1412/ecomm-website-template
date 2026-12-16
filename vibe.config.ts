/**
 * vibe-deploy configuration: WHICH services this store uses, never how to sign in to them.
 * Credentials live in your OS keychain (`vibe-deploy setup`), so this file is safe to commit.
 *
 *   vibe-deploy deploy --dry-run   preview the plan
 *   vibe-deploy deploy             deploy to production
 *   vibe-deploy status             local and remote state
 *   vibe-deploy doctor             diagnose configuration problems
 *
 * Before your first deploy, change projectName and github.repository below.
 * A custom domain: see deployment-guide.md → "Custom domain" (npm run domain:add).
 */

export default {
  version: 1,
  projectName: 'my-store',
  deployment: {
    provider: 'vercel',
    framework: 'nextjs',
    // The store does not ship @vercel/analytics; with this on, vibe-deploy would offer to edit
    // app/layout.tsx and package.json. Turn it on after adding the component yourself.
    analytics: false,
  },
  services: {
    github: true,
    database: 'neon',
    orm: 'drizzle',
    payments: 'stripe',
    storage: 'r2',
    email: 'resend',
  },
  github: {
    repository: 'YOUR-GITHUB-USER/my-store',
    visibility: 'private',
    createIfMissing: true,
    defaultBranch: 'main',
  },
  database: {
    neon: {
      region: 'aws-us-east-2',
      branch: 'main',
      // Previews and `vibe-deploy env pull` get their own branch (a copy of production taken
      // when it is first created), so they never write to production's data.
      previewBranch: 'preview',
      databaseName: 'neondb',
      pooled: true,
    },
  },
  payments: {
    stripe: {
      // Switch to "live" only when the store is ready to take real payments.
      environment: 'test',
      // Products live in the store's own database and are managed in the studio.
      createProducts: false,
      products: [],
      webhook: {
        enabled: true,
        path: '/api/webhooks/stripe',
        // succeeded: records the order even if the shopper's browser never returns.
        // refunded: keeps orders in step with refunds made in the Stripe dashboard.
        events: ['payment_intent.succeeded', 'charge.refunded'],
      },
    },
  },
  storage: {
    r2: {
      // Private: images are served by the app at /media/..., never straight from the bucket.
      publicAccess: 'private',
      createIfMissing: true,
    },
  },
  email: {
    resend: {},
  },
  migrations: {
    enabled: true,
    configPath: 'drizzle.config.ts',
    directory: 'app/db/migrations',
    // Migrations are generated during development and committed (npm run db:generate), so a
    // deploy applies exactly what is in git.
    generate: false,
    allowDestructive: false,
    // A Neon backup branch before each migration (`vibe-deploy rollback --database` restores it).
    backup: true,
    keepBackups: 2,
  },
  secrets: [
    {
      key: 'AUTH_SECRET',
      description: 'Signs sign-in sessions. Any long random string: `npx auth secret` makes one.',
      url: 'https://authjs.dev/getting-started/deployment#auth_secret',
    },
    {
      key: 'OWNER_EMAIL',
      description:
        'Your email. Sign up with it on the deployed store and confirm it: that account becomes the admin. Until your own domain is verified in Resend, confirmation emails reach only the address you signed up to Resend with, so use that address (or set up Google sign-in).',
    },
    {
      key: 'OWNER_SETUP_TOKEN',
      description:
        'Optional fallback if the OWNER_EMAIL confirmation email cannot reach you: a long random code. Sign in with any account, open /admin/setup and enter it (works only while the store has no admin). Remove it afterwards.',
      optional: true,
    },
    {
      key: 'AUTH_GOOGLE_ID',
      description: 'Google sign-in (optional): OAuth client id.',
      url: 'https://console.cloud.google.com/apis/credentials',
      optional: true,
    },
    {
      key: 'AUTH_GOOGLE_SECRET',
      description: 'Google sign-in (optional): OAuth client secret.',
      url: 'https://console.cloud.google.com/apis/credentials',
      optional: true,
    },
  ],
  env: {
    public: {
      // ISO 4217, two-decimal currencies (USD, EUR, GBP, CAD, AUD …). Set once, before the first sale.
      NEXT_PUBLIC_STORE_CURRENCY: 'USD',
    },
    // Checked after the providers have contributed theirs: a missing one stops the deploy before
    // the build, instead of a site that fails at checkout or at its first upload.
    required: [
      'AUTH_SECRET',
      'OWNER_EMAIL',
      'NEXT_PUBLIC_APP_URL',
      'DATABASE_URL',
      'DATABASE_URL_UNPOOLED',
      'STRIPE_SECRET_KEY',
      'NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY',
      'STRIPE_WEBHOOK_SECRET',
      'R2_ENDPOINT',
      'R2_ACCESS_KEY_ID',
      'R2_SECRET_ACCESS_KEY',
      'R2_BUCKET_NAME',
      'RESEND_API_KEY',
      'RESEND_FROM_EMAIL',
    ],
  },
  healthCheckPath: '/api/health',
};
