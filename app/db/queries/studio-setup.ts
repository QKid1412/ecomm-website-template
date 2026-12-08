import { sql } from 'drizzle-orm';

import { db } from '@/app/db';
import { categories, orders, productImages, products, storeSettings } from '@/app/db/schema';
import { checkEnv } from '@/app/lib/env-check';
import { DEFAULT_SETTINGS, withDefaults } from '@/app/lib/settings';
import { PLACEHOLDER_IMAGE } from '@/app/lib/utils';

export interface SetupStep {
  id: string;
  title: string;
  detail: string;
  href: string;
  done: boolean;
}

/**
 * The first-run checklist on the overview: what a new store still needs, from the database and
 * the configuration (names of what is missing, never values). Callers must have checked
 * requireAdminPage().
 */
export async function getSetupProgress() {
  const [[row], { rows: counts }] = await Promise.all([
    db
      .select({ settings: storeSettings.settings })
      .from(storeSettings)
      .where(sql`id = 1`),
    db.execute<{
      collections: number;
      products: number;
      active: number;
      without_photo: number;
      orders: number;
    }>(sql`
      select
        (select count(*) from ${categories})::int as collections,
        (select count(*) from ${products})::int as products,
        (select count(*) from ${products} where status = 'active')::int as active,
        (select count(*) from ${products} p where p.status = 'active' and (
          p.imageurl = ${PLACEHOLDER_IMAGE}
          or not exists (select 1 from ${productImages} i where i.product_id = p.id)
        ))::int as without_photo,
        (select count(*) from ${orders})::int as orders`),
  ]);
  const settings = row ? withDefaults(row.settings) : DEFAULT_SETTINGS;
  const count = counts[0];
  const report = checkEnv(process.env);
  const services = [
    [
      'Payments (Stripe)',
      ['STRIPE_SECRET_KEY', 'NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY', 'STRIPE_WEBHOOK_SECRET'],
    ],
    ['Email (Resend)', ['RESEND_API_KEY', 'RESEND_FROM_EMAIL']],
    [
      'Image storage (R2)',
      ['R2_ENDPOINT', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET_NAME'],
    ],
  ] as const;
  const problems = [...report.errors, ...report.warnings];
  const missing = services
    .filter(([, names]) => problems.some((p) => names.some((name) => p.name.includes(name))))
    .map(([label]) => label);
  const testMode = /^(sk|rk)_test_/.test(process.env.STRIPE_SECRET_KEY ?? '');

  const steps: SetupStep[] = [
    {
      id: 'brand',
      title: 'Name your store and add your logo',
      detail: 'Settings → Store and Brand: name, tagline, logo, theme and home page.',
      href: '/admin/settings',
      done: Boolean(row) && settings.name !== DEFAULT_SETTINGS.name,
    },
    {
      id: 'contact',
      title: 'Add a contact email',
      detail: 'Shown on the contact page; new-order emails are sent there.',
      href: '/admin/settings',
      done: Boolean(settings.contactEmail),
    },
    {
      id: 'collections',
      title: 'Create your collections',
      detail: 'Products on sale belong to a collection.',
      href: '/admin/categories',
      done: Number(count.collections) > 0,
    },
    {
      id: 'products',
      title: 'Add products and put them on sale',
      detail:
        Number(count.products) === 0
          ? 'Add your own, import a CSV, or load the sample catalogue to see the store filled.'
          : 'New products start as drafts; publish them from the product editor.',
      href: '/admin/products',
      done: Number(count.active) > 0,
    },
    {
      id: 'photos',
      title: 'Give every product a photo',
      detail:
        Number(count.without_photo) > 0
          ? `${count.without_photo} ${Number(count.without_photo) === 1 ? 'product on sale has' : 'products on sale have'} no photo of its own yet.`
          : 'Upload photos in the product editor.',
      href: '/admin/products?status=active',
      done: Number(count.active) > 0 && Number(count.without_photo) === 0,
    },
    {
      id: 'services',
      title: 'Connect payments, email and image storage',
      detail: missing.length
        ? `Still to set up: ${missing.join(', ')}. Run npm run env:check for details.`
        : 'Stripe, Resend and image storage are configured.',
      href: '/admin',
      done: missing.length === 0,
    },
    {
      id: 'purchase',
      title: 'Make a test purchase',
      detail: testMode
        ? 'Stripe is in test mode: pay with card 4242 4242 4242 4242, any future date and any CVC.'
        : 'Buy something yourself to check checkout, emails and fulfilment end to end.',
      href: '/shop',
      done: Number(count.orders) > 0,
    },
  ];

  return {
    steps,
    remaining: steps.filter((step) => !step.done).length,
    emptyCatalogue: Number(count.products) === 0,
    setupTokenLeft: (process.env.OWNER_SETUP_TOKEN?.trim().length ?? 0) > 0,
  };
}
