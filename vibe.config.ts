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
        events: ['payment_intent.succeeded'],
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
    generate: true,
    allowDestructive: false,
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
        'Your email. Sign up with it on the deployed store and confirm it: that account becomes the admin.',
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
    required: ['AUTH_SECRET', 'DATABASE_URL', 'STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET'],
  },
  healthCheckPath: '/api/health',
};
