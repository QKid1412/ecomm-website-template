/**
 * Attacks a running local build with Neon and Stripe in test mode, then removes everything it
 * created. Refuses non-local targets, live Stripe keys and non-development databases.
 *   npm run build && npm start, then npm run test:security
 */
import assert from 'node:assert/strict';
import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { after, before, describe, it } from 'node:test';

import { neon } from '@neondatabase/serverless';
import Stripe from 'stripe';

import '../../app/db/env';

import { assertDevelopmentDatabase } from '../../app/db/dev-guard';

// --- Environment and guards

const BASE = process.env.SECURITY_TEST_BASE_URL ?? 'http://localhost:3000';
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) {
  throw new Error(`Refusing to attack a non-local target: ${BASE}`);
}
if (!process.env.STRIPE_SECRET_KEY?.startsWith('sk_test_')) {
  throw new Error('Refusing to run: STRIPE_SECRET_KEY is not a Stripe test key');
}
assertDevelopmentDatabase('run the security suite');

const sql = neon(process.env.DATABASE_URL!);
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
  apiVersion: '2023-10-16' as Stripe.LatestApiVersion,
});

const RUN = randomBytes(4).toString('hex');
const randomIp = () => `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`;
const password = () => `Pw-${randomBytes(12).toString('base64url')}`;

// --- HTTP client with a cookie jar and a fixed client IP

class Client {
  jar = new Map<string, string>();
  constructor(public ip = randomIp()) {}

  private headers(extra: Record<string, string> = {}) {
    return {
      cookie: [...this.jar].map(([k, v]) => `${k}=${v}`).join('; '),
      'x-forwarded-for': this.ip,
      ...extra,
    };
  }

  private store(response: Response) {
    for (const cookie of response.headers.getSetCookie()) {
      const [pair] = cookie.split(';');
      const index = pair.indexOf('=');
      const name = pair.slice(0, index);
      const value = pair.slice(index + 1);
      if (!value || /max-age=0|expires=thu, 01 jan 1970/i.test(cookie)) this.jar.delete(name);
      else this.jar.set(name, value);
    }
  }

  async json(method: string, path: string, body?: unknown) {
    const response = await fetch(BASE + path, {
      method,
      redirect: 'manual',
      headers: this.headers(body === undefined ? {} : { 'content-type': 'application/json' }),
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    this.store(response);
    const data = (await response.json().catch(() => null)) as Record<string, any> | null;
    return { status: response.status, data, headers: response.headers };
  }

  private async form(path: string, fields: Record<string, string>) {
    const response = await fetch(BASE + path, {
      method: 'POST',
      redirect: 'manual',
      headers: this.headers({ 'content-type': 'application/x-www-form-urlencoded' }),
      body: new URLSearchParams(fields),
    });
    this.store(response);
    return response;
  }

  /** Signs in through Auth.js's real credentials endpoint. Returns the error code, if any. */
  async signIn(email: string, pass: string): Promise<{ ok: boolean; code: string | null }> {
    const { data } = await this.json('GET', '/api/auth/csrf');
    const response = await this.form('/api/auth/callback/credentials', {
      csrfToken: data!.csrfToken,
      email,
      password: pass,
      callbackUrl: `${BASE}/`,
    });
    const location = new URL(response.headers.get('location') ?? BASE, BASE);
    const session = await this.json('GET', '/api/auth/session');
    return { ok: Boolean(session.data?.user?.id), code: location.searchParams.get('code') };
  }

  /** A request with a raw body of the given type (a CSV upload, say). */
  async send(
    method: string,
    path: string,
    body: string,
    contentType: string,
    extraHeaders: Record<string, string> = {}
  ) {
    const response = await fetch(BASE + path, {
      method,
      redirect: 'manual',
      headers: this.headers({ 'content-type': contentType, ...extraHeaders }),
      body,
    });
    this.store(response);
    return response;
  }

  /** A page request (not JSON), without following redirects. */
  async page(path: string, extraHeaders: Record<string, string> = {}) {
    const response = await fetch(BASE + path, {
      redirect: 'manual',
      headers: this.headers(extraHeaders),
    });
    this.store(response);
    return response;
  }

  async signOut() {
    const { data } = await this.json('GET', '/api/auth/csrf');
    await this.form('/api/auth/signout', { csrfToken: data!.csrfToken, callbackUrl: `${BASE}/` });
  }

  clone() {
    const copy = new Client(this.ip);
    copy.jar = new Map(this.jar);
    return copy;
  }
}

async function createUser(label: string) {
  const email = `sec-${RUN}-${label}@store.test`;
  const pass = password();
  const client = new Client();
  const signup = await client.json('POST', '/api/auth/signup', {
    email,
    password: pass,
    full_name: `Security ${label}`,
  });
  assert.equal(signup.status, 201, `signup ${label}: ${JSON.stringify(signup.data)}`);
  const signedIn = await client.signIn(email, pass);
  assert.ok(signedIn.ok, `sign-in ${label}`);
  return { client, email, password: pass, id: signup.data!.user.id as string };
}

/** Pays a PaymentIntent with one of Stripe's test PaymentMethods. */
async function pay(paymentIntentId: string, paymentMethod = 'pm_card_visa') {
  return stripe.paymentIntents.confirm(paymentIntentId, {
    payment_method: paymentMethod,
    return_url: `${BASE}/payment-success`,
  });
}

const piId = (clientSecret: string) => clientSecret.split('_secret_')[0];
const SHIPPING = {
  firstName: 'Sec',
  lastName: 'Test',
  address: '1 Test St',
  city: 'Testville',
  state: 'CA',
  zipCode: '94105',
  country: 'US',
};

const WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET;
if (!WEBHOOK_SECRET)
  throw new Error('Set STRIPE_WEBHOOK_SECRET in .env.local (any whsec_ value works locally)');

/** Delivers a Stripe-signed (or deliberately mis-signed) event to the webhook. */
async function sendWebhook(event: object, sign = true) {
  const payload = JSON.stringify(event);
  const signature = sign
    ? stripe.webhooks.generateTestHeaderString({ payload, secret: WEBHOOK_SECRET! })
    : 't=1,v1=0000';
  const response = await fetch(`${BASE}/api/webhooks/stripe`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'stripe-signature': signature },
    body: payload,
  });
  return { status: response.status, data: (await response.json().catch(() => null)) as any };
}

const succeededEvent = (paymentIntentId: string, metadata: Record<string, string>) => ({
  id: `evt_test_${randomBytes(8).toString('hex')}`,
  object: 'event',
  type: 'payment_intent.succeeded',
  data: { object: { id: paymentIntentId, object: 'payment_intent', metadata } },
});

/** Stock across a test product's variants (each fixture piece has exactly one). */
async function stockOf(productId: string) {
  const [row] =
    await sql`select coalesce(sum(stock), 0)::int as stock from product_variants where product_id = ${productId}`;
  return row.stock as number;
}

/** Each fixture product's single variant and canonical slug, filled in before(). */
const VARIANT: Record<string, string> = {};
const SLUG: Record<string, string> = {};
const v = (productId: string) => VARIANT[productId];

// --- Fixtures

let A: Awaited<ReturnType<typeof createUser>>;
let B: Awaited<ReturnType<typeof createUser>>;
/** A second buyer for the negative payment cases, so A stays under its own order limit. */
let C: Awaited<ReturnType<typeof createUser>>;
let ADMIN: Awaited<ReturnType<typeof createUser>>;
const anon = new Client();
let EXPENSIVE: string; // $100.00, stock 5 — created for this run
let CHEAP: { id: string; cents: number }; // $20.00, stock 200 — created for this run
let LAST_UNIT: string; // stock 1 — for the oversell race
let CATEGORY: string;
const createdUserIds: string[] = [];
/** Products and categories made directly in SQL by later suites; removed in after(). */
const testProductIds: string[] = [];
const testCategoryIds: string[] = [];

before(async () => {
  A = await createUser('a');
  B = await createUser('b');
  C = await createUser('c');
  ADMIN = await createUser('admin');
  createdUserIds.push(A.id, B.id, C.id, ADMIN.id);
  await sql`insert into user_roles (user_id, role_id) select ${ADMIN.id}, id from roles where name = 'admin'`;

  const [category] = await sql`select id from categories order by name limit 1`;
  CATEGORY = category.id;
  const createProduct = async (name: string, price: number, stock: number) => {
    const response = await ADMIN.client.json('POST', '/api/admin/products', {
      name: `${name} ${RUN}`,
      status: 'active',
      category_id: category.id,
      variants: [{ price, stock }],
    });
    assert.equal(response.status, 201, JSON.stringify(response.data));
    return response.data!.product.id as string;
  };
  EXPENSIVE = await createProduct('Security Test Piece', 100, 5);
  CHEAP = { id: await createProduct('Security Test Piece (cheap)', 20, 200), cents: 2000 };
  LAST_UNIT = await createProduct('Security Test Piece (last unit)', 40, 1);

  for (const productId of [EXPENSIVE, CHEAP.id, LAST_UNIT]) {
    const [row] =
      await sql`select v.id, p.slug from product_variants v join products p on p.id = v.product_id where p.id = ${productId}`;
    VARIANT[productId] = row.id;
    SLUG[productId] = row.slug;
  }
});

after(async () => {
  // Orders outlive accounts (0006), so they go first: everything bought from a test piece, then
  // anything left on a test account. Profiles cascade to cart, wishlist, roles and credentials.
  const pieces = [EXPENSIVE, CHEAP?.id, LAST_UNIT, ...testProductIds].filter(Boolean);
  await sql`delete from orders where id in (select order_id from order_items where product_id = any(${pieces}))`;
  if (createdUserIds.length) {
    await sql`delete from orders where user_id = any(${createdUserIds})`;
    await sql`delete from profiles where id = any(${createdUserIds})`;
  }
  await sql`delete from products where id = any(${pieces})`;
  if (testCategoryIds.length) await sql`delete from categories where id = any(${testCategoryIds})`;
});

// --- Money: the browser cannot choose the price

describe('payment amount is server-authoritative', () => {
  it('ignores client price, subtotal, total and amount — charges the Neon price', async () => {
    const response = await A.client.json('POST', '/api/create-payment-intent', {
      shipping_address: SHIPPING,
      amount: 1,
      total: 1,
      subtotal: 1,
      items: [{ variant_id: v(EXPENSIVE), quantity: 1, price: 1, price_at_time: 1, total: 1 }],
    });
    assert.equal(response.status, 200);
    // $100 is under the $150 threshold, so $8 shipping is added — by the server.
    assert.equal(response.data!.subtotal, '100.00');
    assert.equal(response.data!.shipping, '8.00');
    assert.equal(response.data!.amount, '108.00');
    const pi = await stripe.paymentIntents.retrieve(piId(response.data!.clientSecret));
    assert.equal(pi.amount, 10800);
    assert.equal(pi.shipping?.address?.postal_code, '94105');
    assert.equal(pi.currency, 'usd');
    assert.equal(pi.metadata.userId, A.id);
  });

  it('cannot get the expensive piece by swapping the product id — pays the swapped piece’s own price', async () => {
    const response = await A.client.json('POST', '/api/create-payment-intent', {
      shipping_address: SHIPPING,
      items: [{ variant_id: v(CHEAP.id), quantity: 1, price: 100 }],
    });
    const pi = await stripe.paymentIntents.retrieve(piId(response.data!.clientSecret));
    assert.equal(pi.amount, CHEAP.cents + 800);
    assert.ok(!pi.metadata.lines_0.includes(v(EXPENSIVE)));
  });

  for (const [label, quantity, status] of [
    ['zero', 0, 400],
    ['negative', -3, 400],
    ['fractional', 1.5, 400],
    ['extremely large', 1_000_000, 400],
    ['above stock', 6, 409],
  ] as const) {
    it(`rejects a ${label} quantity (${status})`, async () => {
      const response = await A.client.json('POST', '/api/create-payment-intent', {
        shipping_address: SHIPPING,
        items: [{ variant_id: v(EXPENSIVE), quantity }],
      });
      assert.equal(response.status, status);
    });
  }

  it('rejects nonexistent and malformed product ids', async () => {
    const missing = await A.client.json('POST', '/api/create-payment-intent', {
      shipping_address: SHIPPING,
      items: [{ variant_id: '00000000-0000-4000-8000-000000000000', quantity: 1 }],
    });
    assert.equal(missing.status, 400);
    const malformed = await A.client.json('POST', '/api/create-payment-intent', {
      shipping_address: SHIPPING,
      items: [{ variant_id: "x' or 1=1 --", quantity: 1 }],
    });
    assert.equal(malformed.status, 400);
  });

  it('requires a session', async () => {
    const response = await anon.json('POST', '/api/create-payment-intent', {
      shipping_address: SHIPPING,
      items: [{ variant_id: v(EXPENSIVE), quantity: 1 }],
    });
    assert.equal(response.status, 401);
  });
});

// --- Orders: only for a verified, unused payment

describe('orders require a verified payment', () => {
  let paidIntent: string;
  let orderId: string;

  it('records a paid order with Neon prices, ignoring client money and user ids', async () => {
    const intent = await A.client.json('POST', '/api/create-payment-intent', {
      shipping_address: SHIPPING,
      items: [{ variant_id: v(EXPENSIVE), quantity: 2 }],
    });
    paidIntent = piId(intent.data!.clientSecret);
    assert.equal((await pay(paidIntent)).status, 'succeeded');

    const response = await A.client.json('POST', '/api/orders', {
      payment_intent_id: paidIntent,
      shipping_address: SHIPPING,
      total: 1,
      user_id: B.id,
      items: [{ variant_id: v(EXPENSIVE), quantity: 50, price_at_time: 0.01 }],
    });
    assert.equal(response.status, 201, JSON.stringify(response.data));
    orderId = response.data!.order.id;

    const [order] =
      await sql`select user_id, total, stripe_payment_intent_id from orders where id = ${orderId}`;
    assert.equal(order.user_id, A.id);
    assert.equal(order.total, '200.00');
    assert.equal(order.stripe_payment_intent_id, paidIntent);
    const items = await sql`
      select product_id, variant_id, product_name, quantity, price_at_time
      from order_items where order_id = ${orderId}`;
    assert.deepEqual(items, [
      {
        product_id: EXPENSIVE,
        variant_id: v(EXPENSIVE),
        product_name: `Security Test Piece ${RUN}`,
        quantity: 2,
        price_at_time: '100.00',
      },
    ]);
    assert.equal(await stockOf(EXPENSIVE), 3, 'stock decremented with the order');
  });

  it('rejects replaying the same PaymentIntent (409) and keeps one order', async () => {
    const replay = await A.client.json('POST', '/api/orders', {
      payment_intent_id: paidIntent,
      shipping_address: SHIPPING,
    });
    assert.equal(replay.status, 409);
    assert.equal(replay.data!.code, 'ORDER_EXISTS');
    const rows =
      await sql`select count(*)::int as n from orders where stripe_payment_intent_id = ${paidIntent}`;
    assert.equal(rows[0].n, 1);
  });

  it('allows exactly one order when the same payment is submitted concurrently', async () => {
    const intent = await A.client.json('POST', '/api/create-payment-intent', {
      shipping_address: SHIPPING,
      items: [{ variant_id: v(CHEAP.id), quantity: 1 }],
    });
    const id = piId(intent.data!.clientSecret);
    await pay(id);
    const attempts = await Promise.all(
      Array.from({ length: 5 }, () =>
        A.client.json('POST', '/api/orders', { payment_intent_id: id, shipping_address: SHIPPING })
      )
    );
    const statuses = attempts.map((attempt) => attempt.status).sort();
    assert.deepEqual(statuses, [201, 409, 409, 409, 409]);
    const rows =
      await sql`select count(*)::int as n from orders where stripe_payment_intent_id = ${id}`;
    assert.equal(rows[0].n, 1);
  });

  it("rejects another user's successful PaymentIntent (403) — no order for either user", async () => {
    const intent = await A.client.json('POST', '/api/create-payment-intent', {
      shipping_address: SHIPPING,
      items: [{ variant_id: v(CHEAP.id), quantity: 1 }],
    });
    const id = piId(intent.data!.clientSecret);
    await pay(id);
    const stolen = await B.client.json('POST', '/api/orders', {
      payment_intent_id: id,
      shipping_address: SHIPPING,
    });
    assert.equal(stolen.status, 403);
    const rows =
      await sql`select count(*)::int as n from orders where stripe_payment_intent_id = ${id}`;
    assert.equal(rows[0].n, 0);
  });

  it('rejects an unpaid PaymentIntent (402)', async () => {
    const intent = await C.client.json('POST', '/api/create-payment-intent', {
      shipping_address: SHIPPING,
      items: [{ variant_id: v(CHEAP.id), quantity: 1 }],
    });
    const response = await C.client.json('POST', '/api/orders', {
      payment_intent_id: piId(intent.data!.clientSecret),
      shipping_address: SHIPPING,
    });
    assert.equal(response.status, 402);
  });

  it('rejects a declined payment (402)', async () => {
    const intent = await C.client.json('POST', '/api/create-payment-intent', {
      shipping_address: SHIPPING,
      items: [{ variant_id: v(CHEAP.id), quantity: 1 }],
    });
    const id = piId(intent.data!.clientSecret);
    await assert.rejects(pay(id, 'pm_card_chargeDeclined'), /declined/i);
    const response = await C.client.json('POST', '/api/orders', {
      payment_intent_id: id,
      shipping_address: SHIPPING,
    });
    assert.equal(response.status, 402);
  });

  it('rejects a paid PaymentIntent whose amount does not match its priced lines', async () => {
    // A PaymentIntent created outside this store's pricing (e.g. with a leaked key or
    // by mistake) that claims to be for the $100 piece but charged $1.
    const forged = await stripe.paymentIntents.create({
      amount: 100,
      currency: 'usd',
      payment_method_types: ['card'],
      metadata: {
        userId: C.id,
        lines_format: 'v1',
        line_count: '1',
        shipping_cents: '0',
        amount_cents: '100',
        lines_0: `${v(EXPENSIVE)}:1:10000`,
      },
    });
    await pay(forged.id);
    const response = await C.client.json('POST', '/api/orders', {
      payment_intent_id: forged.id,
      shipping_address: SHIPPING,
    });
    assert.equal(response.status, 400);
    assert.match(response.data!.error, /amount/i);
  });

  it('rejects a paid PaymentIntent that this checkout did not create', async () => {
    const foreign = await stripe.paymentIntents.create({
      amount: 10000,
      currency: 'usd',
      payment_method_types: ['card'],
      metadata: { userId: C.id },
    });
    await pay(foreign.id);
    const response = await C.client.json('POST', '/api/orders', {
      payment_intent_id: foreign.id,
      shipping_address: SHIPPING,
    });
    assert.equal(response.status, 400);
  });

  it('rejects unknown and malformed PaymentIntent ids, and the old client-priced payload', async () => {
    const unknown = await C.client.json('POST', '/api/orders', {
      payment_intent_id: 'pi_000000000000000000000000',
      shipping_address: SHIPPING,
    });
    assert.equal(unknown.status, 400);
    const legacy = await C.client.json('POST', '/api/orders', {
      total: 1,
      shipping_address: SHIPPING,
      items: [{ variant_id: v(EXPENSIVE), quantity: 1, price_at_time: 1 }],
    });
    assert.equal(legacy.status, 400);
  });

  it("keeps orders private: B cannot read A's order; anonymous cannot list or create", async () => {
    assert.equal((await B.client.json('GET', `/api/orders/${orderId}`)).status, 404);
    assert.ok(
      !(await B.client.json('GET', '/api/orders')).data!.orders.some((o: any) => o.id === orderId)
    );
    assert.equal((await A.client.json('GET', `/api/orders/${orderId}`)).status, 200);
    assert.equal((await anon.json('GET', '/api/orders')).status, 401);
    assert.equal(
      (
        await anon.json('POST', '/api/orders', {
          payment_intent_id: paidIntent,
          shipping_address: SHIPPING,
        })
      ).status,
      401
    );
  });
});

// --- Stripe webhook: orders are recorded even if the browser never returns

describe('stripe webhook', () => {
  let D: Awaited<ReturnType<typeof createUser>>;

  before(async () => {
    D = await createUser('webhook');
    createdUserIds.push(D.id);
  });

  async function paidIntent(client: Client, productId: string, quantity = 1) {
    const intent = await client.json('POST', '/api/create-payment-intent', {
      shipping_address: SHIPPING,
      items: [{ variant_id: v(productId), quantity }],
    });
    assert.equal(intent.status, 200, JSON.stringify(intent.data));
    const pi = await pay(piId(intent.data!.clientSecret));
    assert.equal(pi.status, 'succeeded');
    return pi;
  }

  const ordersFor = (paymentIntentId: string) =>
    sql`select id, status, total, shipping_total, shipping_address from orders where stripe_payment_intent_id = ${paymentIntentId}`;

  it('leaves a payment from another environment alone (shared Stripe account)', async () => {
    // Production, previews and development share one Stripe test account. A payment another
    // environment created must be neither recorded nor refunded here.
    const foreign = `pi_other_env_${RUN}`;
    const response = await sendWebhook(
      succeededEvent(foreign, { userId: A.id, environment: 'somewhere-else' })
    );
    assert.equal(response.status, 200);
    assert.equal(response.data.ignored, 'payment from another environment');
    const [row] = await sql`select id from orders where stripe_payment_intent_id = ${foreign}`;
    assert.equal(row, undefined);
  });

  it('rejects an invalid signature (400) and records nothing', async () => {
    const pi = await paidIntent(D.client, CHEAP.id);
    const response = await sendWebhook(succeededEvent(pi.id, pi.metadata), false);
    assert.equal(response.status, 400);
    assert.equal((await ordersFor(pi.id)).length, 0);
    // Record it through the browser path so this payment is not left without an order.
    const browser = await D.client.json('POST', '/api/orders', { payment_intent_id: pi.id });
    assert.equal(browser.status, 201);
  });

  it('acknowledges other event types without acting', async () => {
    const response = await sendWebhook({
      id: 'evt_test_other',
      object: 'event',
      type: 'customer.created',
      data: { object: { id: 'cus_test' } },
    });
    assert.equal(response.status, 200);
    assert.equal(response.data.ignored, 'customer.created');
  });

  it('ignores payments that this checkout did not create', async () => {
    const response = await sendWebhook(succeededEvent('pi_000000000000000000000000', {}));
    assert.equal(response.status, 200);
    assert.match(response.data.ignored, /not a checkout payment from this store/);
  });

  it('refuses unknown and unpaid PaymentIntents without asking Stripe to retry', async () => {
    const unknown = await sendWebhook(
      succeededEvent('pi_000000000000000000000000', { userId: D.id })
    );
    assert.equal(unknown.status, 200);
    assert.equal(unknown.data.outcome, 'rejected');

    const intent = await D.client.json('POST', '/api/create-payment-intent', {
      shipping_address: SHIPPING,
      items: [{ variant_id: v(CHEAP.id), quantity: 1 }],
    });
    const unpaid = piId(intent.data!.clientSecret);
    const response = await sendWebhook(succeededEvent(unpaid, { userId: D.id }));
    assert.equal(response.status, 200);
    assert.equal((await ordersFor(unpaid)).length, 0);
  });

  it('records the order when the browser never returns; the browser then gets ORDER_EXISTS', async () => {
    const stockBefore = await stockOf(CHEAP.id);
    const pi = await paidIntent(D.client, CHEAP.id, 2);

    const response = await sendWebhook(succeededEvent(pi.id, pi.metadata));
    assert.equal(response.status, 200, JSON.stringify(response.data));
    assert.ok(response.data.order?.id);

    const [order] = await ordersFor(pi.id);
    assert.equal(order.status, 'processing');
    assert.equal(order.total, '48.00'); // 2 × $20 + $8 shipping
    assert.equal(order.shipping_total, '8.00');
    assert.equal(order.shipping_address.fullName, 'Sec Test');
    assert.equal(order.shipping_address.email, D.email);
    assert.equal(await stockOf(CHEAP.id), stockBefore - 2);

    const browser = await D.client.json('POST', '/api/orders', { payment_intent_id: pi.id });
    assert.equal(browser.status, 409);
    assert.equal(browser.data!.code, 'ORDER_EXISTS');
    assert.equal(browser.data!.order.id, order.id);
  });

  it('records exactly one order under concurrent webhook retries and a browser return', async () => {
    const stockBefore = await stockOf(CHEAP.id);
    const pi = await paidIntent(D.client, CHEAP.id);
    const event = succeededEvent(pi.id, pi.metadata);

    const results = await Promise.all([
      ...Array.from({ length: 4 }, () => sendWebhook(event)),
      D.client.json('POST', '/api/orders', { payment_intent_id: pi.id }),
    ]);
    for (const result of results.slice(0, 4)) assert.equal(result.status, 200);
    assert.equal((await ordersFor(pi.id)).length, 1);
    assert.equal(await stockOf(CHEAP.id), stockBefore - 1, 'stock decremented once');
  });
});

// --- Stock: the last unit can be sold only once

describe('stock', () => {
  let E: Awaited<ReturnType<typeof createUser>>;
  let F: Awaited<ReturnType<typeof createUser>>;

  before(async () => {
    E = await createUser('stock-e');
    F = await createUser('stock-f');
    createdUserIds.push(E.id, F.id);
  });

  it('refunds the second buyer of the last unit instead of overselling', async () => {
    const intents = await Promise.all(
      [E, F].map((user) =>
        user.client.json('POST', '/api/create-payment-intent', {
          shipping_address: SHIPPING,
          items: [{ variant_id: v(LAST_UNIT), quantity: 1 }],
        })
      )
    );
    const ids = intents.map((intent) => piId(intent.data!.clientSecret));
    await Promise.all(ids.map((id) => pay(id)));

    // E returns in the browser while F's webhook arrives at the same moment.
    const [browser, webhook] = await Promise.all([
      E.client.json('POST', '/api/orders', { payment_intent_id: ids[0] }),
      sendWebhook(succeededEvent(ids[1], { userId: F.id })),
    ]);
    const outcomes = [
      browser.status === 201 ? 'sold' : browser.data!.code,
      webhook.data.order ? 'sold' : webhook.data.outcome,
    ].sort();
    assert.deepEqual(outcomes, ['REFUNDED_OUT_OF_STOCK', 'sold']);

    assert.equal(await stockOf(LAST_UNIT), 0, 'never negative');
    const rows = await sql`
      select o.status, o.stripe_payment_intent_id as pi from orders o
      join order_items i on i.order_id = o.id where i.product_id = ${LAST_UNIT}`;
    assert.deepEqual(rows.map((row) => row.status).sort(), ['processing', 'refunded']);

    const loser = rows.find((row) => row.status === 'refunded')!.pi as string;
    const refunds = await stripe.refunds.list({ payment_intent: loser });
    assert.equal(refunds.data.length, 1);
    assert.equal(refunds.data[0].amount, 4800); // $40 + $8 shipping, in full
  });

  it('a sold-out piece cannot even start a checkout', async () => {
    const response = await E.client.json('POST', '/api/create-payment-intent', {
      shipping_address: SHIPPING,
      items: [{ variant_id: v(LAST_UNIT), quantity: 1 }],
    });
    assert.equal(response.status, 409);
  });

  it('the database refuses negative stock outright', async () => {
    await assert.rejects(
      sql`update product_variants set stock = -1 where product_id = ${LAST_UNIT}`,
      /product_variants_stock_non_negative/
    );
  });
});

// --- Cart: guest bag merge and absolute quantities

describe('cart', () => {
  let G: Awaited<ReturnType<typeof createUser>>;

  before(async () => {
    G = await createUser('cart');
    createdUserIds.push(G.id);
  });

  const cartOf = async (client: Client) =>
    Object.fromEntries(
      (await client.json('GET', '/api/cart')).data!.cart.map((line: any) => [
        line.product.id,
        line.quantity,
      ])
    );

  it('setting a quantity on a line the server does not have yet creates it', async () => {
    const response = await G.client.json('POST', '/api/cart', {
      variant_id: v(CHEAP.id),
      quantity: 3,
      mode: 'set',
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await cartOf(G.client), { [CHEAP.id]: 3 });
  });

  it('merging a guest bag keeps the larger quantity of each piece and adds new ones', async () => {
    const response = await G.client.json('POST', '/api/cart', {
      mode: 'merge',
      items: [
        { variant_id: v(CHEAP.id), quantity: 2 }, // server already has 3 → stays 3
        { variant_id: v(EXPENSIVE), quantity: 1 }, // new → added
        { variant_id: '00000000-0000-4000-8000-000000000000', quantity: 1 }, // unknown → dropped
      ],
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await cartOf(G.client), { [CHEAP.id]: 3, [EXPENSIVE]: 1 });

    // Repeating the merge (another tab, a reload) changes nothing.
    await G.client.json('POST', '/api/cart', {
      mode: 'merge',
      items: [{ variant_id: v(EXPENSIVE), quantity: 1 }],
    });
    assert.deepEqual(await cartOf(G.client), { [CHEAP.id]: 3, [EXPENSIVE]: 1 });
  });

  it('refuses unknown or malformed products instead of failing', async () => {
    for (const productId of ['00000000-0000-4000-8000-000000000000', 'not-a-uuid']) {
      const cart = await G.client.json('POST', '/api/cart', { variant_id: productId, quantity: 1 });
      const wish = await G.client.json('POST', '/api/wishlist', { product_id: productId });
      assert.ok([400, 404].includes(cart.status), `cart ${productId}: ${cart.status}`);
      assert.ok([400, 404].includes(wish.status), `wishlist ${productId}: ${wish.status}`);
    }
  });

  it('merge is scoped to the signed-in shopper', async () => {
    assert.equal((await anon.json('POST', '/api/cart', { mode: 'merge', items: [] })).status, 401);
  });

  it('keeps every line between 1 and 99, whatever the request says', async () => {
    const add = (quantity: unknown, mode?: string) =>
      G.client.json('POST', '/api/cart', { variant_id: v(CHEAP.id), quantity, mode });
    for (const quantity of [0, -5, 100, 2 ** 31, 1.5, '3'])
      assert.equal((await add(quantity)).status, 400, `add ${quantity}`);
    for (const quantity of [-1, 100]) assert.equal((await add(quantity, 'set')).status, 400);

    assert.equal((await add(60, 'set')).status, 200);
    assert.equal((await add(60)).status, 200, 'an addition past 99 is capped, not an error');
    assert.equal((await cartOf(G.client))[CHEAP.id], 99);
    assert.equal((await add(0, 'set')).status, 200, 'setting 0 removes the line');
    assert.equal((await cartOf(G.client))[CHEAP.id], undefined);
  });
});

// --- Authorization

describe('authorization', () => {
  it('denies anonymous access to every user-scoped route', async () => {
    for (const [method, path] of [
      ['GET', '/api/me'],
      ['PATCH', '/api/me'],
      ['GET', '/api/cart'],
      ['POST', '/api/cart'],
      ['GET', '/api/wishlist'],
      ['POST', '/api/wishlist'],
      ['POST', '/api/checkout/quote'],
    ]) {
      const response = await anon.json(method, path, method === 'GET' ? undefined : {});
      assert.equal(response.status, 401, `${method} ${path}`);
    }
  });

  it('admin routes: anonymous 401, regular user 403, admin succeeds', async () => {
    const calls: Array<[string, string, unknown?]> = [
      ['POST', '/api/admin/products', { name: 'x', variants: [{ price: 1 }] }],
      ['PATCH', `/api/admin/products/${EXPENSIVE}`, { name: 'x' }],
      ['DELETE', `/api/admin/products/${EXPENSIVE}`],
      [
        'POST',
        `/api/admin/variants/${v(EXPENSIVE)}/stock`,
        { operation: 'remove', quantity: 1, reason: 'not allowed' },
      ],
      ['GET', '/api/admin/orders'],
    ];
    for (const [method, path, body] of calls) {
      assert.equal((await anon.json(method, path, body)).status, 401, `anon ${method} ${path}`);
      assert.equal((await B.client.json(method, path, body)).status, 403, `user ${method} ${path}`);
    }
    const [row] = await sql`select price from product_variants where product_id = ${EXPENSIVE}`;
    assert.equal(row.price, '100.00', 'denied writes must not change the product');

    const before = await stockOf(EXPENSIVE);
    const adjusted = await ADMIN.client.json('POST', `/api/admin/variants/${v(EXPENSIVE)}/stock`, {
      operation: 'add',
      quantity: 1,
      reason: 'authorization check',
    });
    assert.equal(adjusted.status, 200);
    assert.equal(await stockOf(EXPENSIVE), before + 1);
    assert.equal((await ADMIN.client.json('GET', '/api/admin/orders')).status, 200);
  });

  it("cross-user: B cannot read or change A's cart, wishlist or profile via ids", async () => {
    await A.client.json('POST', '/api/cart', { variant_id: v(CHEAP.id), quantity: 2 });
    await A.client.json('POST', '/api/wishlist', { product_id: CHEAP.id });

    assert.equal((await B.client.json('GET', `/api/cart?user_id=${A.id}`)).data!.cart.length, 0);
    await B.client.json('DELETE', `/api/cart?user_id=${A.id}`);
    await B.client.json('POST', '/api/cart', {
      user_id: A.id,
      variant_id: v(EXPENSIVE),
      quantity: 1,
    });
    const aCart = (await A.client.json('GET', '/api/cart')).data!.cart;
    assert.deepEqual(
      aCart.map((line: any) => [line.product.id, line.quantity]),
      [[CHEAP.id, 2]]
    );

    assert.equal(
      (await B.client.json('GET', `/api/wishlist?user_id=${A.id}`)).data!.wishlist.length,
      0
    );
    await B.client.json('DELETE', `/api/wishlist?product_id=${CHEAP.id}&user_id=${A.id}`);
    assert.equal((await A.client.json('GET', '/api/wishlist')).data!.wishlist.length, 1);

    await B.client.json('PATCH', `/api/me?id=${A.id}`, {
      id: A.id,
      user_id: A.id,
      full_name: 'Hijacked',
    });
    assert.equal((await A.client.json('GET', '/api/me')).data!.profile.full_name, 'Security a');
    assert.equal((await B.client.json('GET', `/api/me?id=${A.id}`)).data!.user.id, B.id);
  });

  it('profile updates accept only profile fields, within their lengths', async () => {
    const patch = (body: object) => A.client.json('PATCH', '/api/me', body);
    assert.equal((await patch({ full_name: 'Security a', role: 'admin' })).status, 400);
    assert.equal((await patch({ email: 'other@store.test' })).status, 400);
    assert.equal((await patch({ city: 'x'.repeat(101) })).status, 400);
    assert.equal((await patch({ country: 'USA' })).status, 400);
    assert.equal((await patch({ phone: 5550101234 })).status, 400);

    const saved = await patch({ city: ' Saint-Jérôme ', country: 'ca' });
    assert.equal(saved.status, 200, JSON.stringify(saved.data));
    assert.equal(saved.data!.profile.city, 'Saint-Jérôme');
    assert.equal(saved.data!.profile.country, 'CA');
    assert.equal((await A.client.json('GET', '/api/me')).data!.profile.full_name, 'Security a');
  });

  it('never returns password hashes', async () => {
    const me = JSON.stringify((await A.client.json('GET', '/api/me')).data);
    const session = JSON.stringify((await A.client.json('GET', '/api/auth/session')).data);
    for (const body of [me, session]) {
      assert.ok(!/scrypt\$|password_hash|passwordHash/.test(body));
    }
  });
});

// --- Authentication and sessions

describe('authentication', () => {
  it('rejects an invalid password with a generic error', async () => {
    const result = await new Client().signIn(A.email, 'not-the-password');
    assert.equal(result.ok, false);
    assert.equal(result.code, 'credentials');
  });

  it('keeps a session across requests', async () => {
    assert.equal((await A.client.json('GET', '/api/me')).status, 200);
    assert.equal((await A.client.json('GET', '/api/me')).status, 200);
  });

  it('sign-out revokes the session: a copied cookie stops working', async () => {
    const user = await createUser('logout');
    createdUserIds.push(user.id);
    const stolen = user.client.clone();
    assert.equal((await stolen.json('GET', '/api/me')).status, 200);
    await user.client.signOut();
    assert.equal((await user.client.json('GET', '/api/me')).status, 401, 'signed-out client');
    assert.equal(
      (await stolen.json('GET', '/api/me')).status,
      401,
      'replayed cookie after sign-out'
    );
  });

  it('a deleted profile loses access immediately', async () => {
    const user = await createUser('deleted');
    assert.equal((await user.client.json('GET', '/api/me')).status, 200);
    await sql`delete from profiles where id = ${user.id}`;
    assert.equal((await user.client.json('GET', '/api/me')).status, 401);
  });
});

// --- Account recovery (emails are read from EMAIL_OUTBOX_FILE, written by the running server)

const OUTBOX = process.env.EMAIL_OUTBOX_FILE;
if (!OUTBOX)
  throw new Error('Set EMAIL_OUTBOX_FILE in .env.local (the server must use the same file)');

/** Emails to `to` whose text includes `match`, waiting briefly (they are sent after the response). */
async function emailsTo(to: string, match: string, { since = 0, atLeast = 1 } = {}) {
  let found: { subject: string; text: string }[] = [];
  for (let attempt = 0; attempt < 50 && found.length < atLeast; attempt++) {
    if (attempt) await new Promise((resolve) => setTimeout(resolve, 100));
    const lines = fs.existsSync(OUTBOX!) ? fs.readFileSync(OUTBOX!, 'utf8').split('\n') : [];
    found = lines
      .filter(Boolean)
      .map((line) => JSON.parse(line) as { to: string; subject: string; text: string; at: number })
      .filter((email) => email.to === to && email.at >= since && email.text.includes(match));
  }
  return found;
}

/** The token from the newest email to `to` linking to `path`. */
async function emailedToken(to: string, path: '/auth/reset' | '/auth/verify', since = 0) {
  const email = (await emailsTo(to, path, { since })).pop();
  if (!email) throw new Error(`No ${path} email for ${to}`);
  return new URL(email.text.match(/https?:\/\/\S+/)![0]).searchParams.get('token')!;
}

async function requestReset(email: string) {
  const since = Date.now();
  const response = await new Client().json('POST', '/api/auth/password-reset', { email });
  assert.equal(response.status, 202);
  return emailedToken(email, '/auth/reset', since);
}

const emailVerified = async (client: Client) =>
  (await client.json('GET', '/api/me')).data!.profile.email_verified as boolean;

describe('account recovery', () => {
  it('answers a reset request identically whether or not the account exists', async () => {
    const known = await new Client().json('POST', '/api/auth/password-reset', { email: A.email });
    const unknown = await new Client().json('POST', '/api/auth/password-reset', {
      email: `nobody-${RUN}@store.test`,
    });
    assert.equal(known.status, 202);
    assert.deepEqual([unknown.status, unknown.data], [known.status, known.data]);
  });

  it('resets the password once, signs out every session and verifies the email', async () => {
    const user = await createUser('reset');
    createdUserIds.push(user.id);
    const stolen = user.client.clone();
    assert.equal(await emailVerified(user.client), false);

    const token = await requestReset(user.email);
    const newPassword = password();
    const reset = await new Client().json('POST', '/api/auth/password-reset/confirm', {
      token,
      password: newPassword,
    });
    assert.equal(reset.status, 200);

    assert.equal((await stolen.json('GET', '/api/me')).status, 401, 'copied cookie after reset');
    assert.equal((await user.client.json('GET', '/api/me')).status, 401, 'own session');
    assert.equal((await new Client().signIn(user.email, user.password)).ok, false, 'old password');
    const fresh = new Client();
    assert.ok((await fresh.signIn(user.email, newPassword)).ok, 'new password');
    assert.equal(await emailVerified(fresh), true);

    const reused = await new Client().json('POST', '/api/auth/password-reset/confirm', {
      token,
      password: password(),
    });
    assert.equal(reused.status, 400);
    assert.equal(reused.data!.code, 'INVALID_TOKEN');
  });

  it('rejects expired, superseded and made-up reset tokens', async () => {
    const user = await createUser('reset-expiry');
    createdUserIds.push(user.id);
    const confirm = (token: string) =>
      new Client().json('POST', '/api/auth/password-reset/confirm', {
        token,
        password: password(),
      });

    const first = await requestReset(user.email);
    const second = await requestReset(user.email);
    assert.equal((await confirm(first)).status, 400, 'superseded by a newer link');

    await sql`update auth_tokens set expires_at = now() - interval '1 minute' where user_id = ${user.id}`;
    assert.equal((await confirm(second)).status, 400, 'expired');
    assert.equal((await confirm(randomBytes(32).toString('base64url'))).status, 400, 'made up');
    assert.ok((await new Client().signIn(user.email, user.password)).ok, 'password unchanged');
  });

  it('verifies the email from the sign-up link, once, only while signed in to that account', async () => {
    const user = await createUser('verify');
    const other = await createUser('verify-other');
    createdUserIds.push(user.id, other.id);
    const token = await emailedToken(user.email, '/auth/verify');
    const verify = () => user.client.json('POST', '/api/auth/verify-email', { token });

    const signedOut = await new Client().json('POST', '/api/auth/verify-email', { token });
    assert.equal(signedOut.status, 401, 'nobody confirms an account they are not signed in to');
    const wrongAccount = await other.client.json('POST', '/api/auth/verify-email', { token });
    assert.equal(wrongAccount.status, 400, 'another account cannot use the link');
    assert.equal(await emailVerified(user.client), false);
    assert.equal((await verify()).status, 200, 'still valid for its own account');
    assert.equal(await emailVerified(user.client), true);
    assert.equal((await verify()).status, 400, 'reused');
  });

  it('resends a verification link that replaces the old one', async () => {
    const user = await createUser('verify-resend');
    createdUserIds.push(user.id);
    const original = await emailedToken(user.email, '/auth/verify');
    const since = Date.now();
    assert.equal((await user.client.json('POST', '/api/auth/verify-email/resend')).status, 202);
    const replacement = await emailedToken(user.email, '/auth/verify', since);

    const verify = (token: string) => user.client.json('POST', '/api/auth/verify-email', { token });
    assert.equal((await verify(original)).status, 400, 'old link retired');
    assert.equal((await verify(replacement)).status, 200);
    const again = await user.client.json('POST', '/api/auth/verify-email/resend');
    assert.equal(again.data!.alreadyVerified, true);
    assert.equal((await anon.json('POST', '/api/auth/verify-email/resend')).status, 401);
  });

  it("an account registered with someone else's address cannot be confirmed by its real owner", async () => {
    // The attacker signs up with the victim's address; the victim clicks the emailed link
    // without the attacker's session. The attacker's account must stay unconfirmed.
    const squatter = await createUser('squat');
    createdUserIds.push(squatter.id);
    const token = await emailedToken(squatter.email, '/auth/verify');
    const victimBrowser = new Client();
    assert.equal(
      (await victimBrowser.json('POST', '/api/auth/verify-email', { token })).status,
      401
    );
    assert.equal(await emailVerified(squatter.client), false);
  });

  it('signing out of all devices revokes every session but allows signing in again', async () => {
    const user = await createUser('revoke-all');
    createdUserIds.push(user.id);
    const laptop = new Client();
    assert.ok((await laptop.signIn(user.email, user.password)).ok);
    const stolen = user.client.clone();

    assert.equal((await user.client.json('POST', '/api/auth/sessions/revoke-all')).status, 200);
    for (const client of [user.client, laptop, stolen]) {
      assert.equal((await client.json('GET', '/api/me')).status, 401);
    }
    assert.ok((await new Client().signIn(user.email, user.password)).ok);
    assert.equal((await anon.json('POST', '/api/auth/sessions/revoke-all')).status, 401);
  });
});

// --- Studio order management

/** A paid, recorded order of `quantity` cheap pieces for `user`. */
async function placeOrder(user: { client: Client }, quantity: number) {
  const intent = await user.client.json('POST', '/api/create-payment-intent', {
    shipping_address: SHIPPING,
    items: [{ variant_id: v(CHEAP.id), quantity }],
  });
  const id = piId(intent.data!.clientSecret);
  await pay(id);
  const order = await user.client.json('POST', '/api/orders', { payment_intent_id: id });
  assert.equal(order.status, 201);
  return { orderId: order.data!.order.id as string, paymentIntentId: id };
}

const setStatus = (client: Client, orderId: string, status: string) =>
  client.json('PATCH', `/api/admin/orders/${orderId}`, { status });

describe('admin orders', () => {
  let H: Awaited<ReturnType<typeof createUser>>;

  before(async () => {
    H = await createUser('admin-orders');
    createdUserIds.push(H.id);
  });

  it('is closed to customers and anonymous visitors', async () => {
    const { orderId } = await placeOrder(H, 1);
    assert.equal((await H.client.json('GET', '/api/admin/orders')).status, 403);
    assert.equal((await anon.json('GET', '/api/admin/orders')).status, 401);
    assert.equal((await setStatus(H.client, orderId, 'shipped')).status, 403);
  });

  it('lists orders by status and moves them forward only', async () => {
    const { orderId } = await placeOrder(H, 1);
    const listed = await ADMIN.client.json('GET', '/api/admin/orders?status=processing');
    assert.ok(listed.data!.orders.some((order: { id: string }) => order.id === orderId));
    assert.equal((await ADMIN.client.json('GET', '/api/admin/orders?status=bogus')).status, 400);

    assert.equal((await setStatus(ADMIN.client, orderId, 'delivered')).status, 409, 'skip');
    assert.equal((await setStatus(ADMIN.client, orderId, 'shipped')).status, 200);
    assert.equal((await setStatus(ADMIN.client, orderId, 'cancelled')).status, 409, 'shipped');
    assert.equal((await setStatus(ADMIN.client, orderId, 'delivered')).status, 200);
    assert.equal((await setStatus(ADMIN.client, orderId, 'processing')).status, 409, 'backward');
    assert.equal((await setStatus(ADMIN.client, orderId, 'completed')).status, 400);
  });

  it('cancelling refunds in full and restocks, once', async () => {
    const before = await stockOf(CHEAP.id);
    const { orderId, paymentIntentId } = await placeOrder(H, 2);
    assert.equal(await stockOf(CHEAP.id), before - 2);

    assert.equal((await setStatus(ADMIN.client, orderId, 'cancelled')).status, 200);
    assert.equal((await setStatus(ADMIN.client, orderId, 'cancelled')).status, 200, 'retry');

    assert.equal(await stockOf(CHEAP.id), before, 'restocked exactly once');
    const refunds = await stripe.refunds.list({ payment_intent: paymentIntentId });
    assert.equal(refunds.data.length, 1);
    assert.equal(refunds.data[0].amount, 2 * CHEAP.cents + 800);
    const [order] = await sql`select status from orders where id = ${orderId}`;
    assert.equal(order.status, 'cancelled');

    const ref = orderId.slice(0, 8).toUpperCase();
    const subjects = (await emailsTo(H.email, orderId, { atLeast: 2 })).map((e) => e.subject);
    assert.deepEqual(
      subjects,
      [`Your order ${ref}`, `Order ${ref} was cancelled`],
      'one confirmation, one cancellation: the retry sends nothing'
    );
  });

  it('answers 404 for unknown and malformed order ids', async () => {
    const unknown = await setStatus(
      ADMIN.client,
      '00000000-0000-4000-8000-000000000000',
      'shipped'
    );
    assert.equal(unknown.status, 404);
    assert.equal((await setStatus(ADMIN.client, 'nope', 'shipped')).status, 404);
  });

  it('records every move with the administrator, in the same statement', async () => {
    const { orderId, paymentIntentId } = await placeOrder(H, 1);
    const url = `/api/admin/orders/${orderId}`;
    const extra = await ADMIN.client.json('PATCH', url, { status: 'shipped', refund: 5 });
    assert.equal(extra.status, 400, 'unknown fields are refused');

    assert.equal((await setStatus(ADMIN.client, orderId, 'shipped')).status, 200);
    assert.equal((await setStatus(ADMIN.client, orderId, 'delivered')).status, 200);
    const [order] =
      await sql`select shipped_at, delivered_at, refunded_cents from orders where id = ${orderId}`;
    assert.ok(order.shipped_at && order.delivered_at, 'shipment dates are stamped');
    assert.equal(order.refunded_cents, 0);

    const { orderId: cancelledId } = await placeOrder(H, 1);
    assert.equal((await setStatus(ADMIN.client, cancelledId, 'cancelled')).status, 200);

    const events = await sql`
      select entity_id, action, actor_id, actor_email, changes from admin_events
      where entity_type = 'order' and entity_id in (${orderId}, ${cancelledId})
      order by created_at`;
    assert.deepEqual(
      events.map((event) => [event.entity_id === orderId ? 'a' : 'b', event.action]),
      [
        ['a', 'order.ship'],
        ['a', 'order.deliver'],
        ['b', 'order.cancel'],
        ['b', 'order.refund'],
      ]
    );
    for (const event of events) {
      assert.equal(event.actor_id, ADMIN.id);
      assert.equal(event.actor_email, ADMIN.email);
    }
    assert.deepEqual(events[0].changes.status, ['processing', 'shipped']);
    const [cancelled] =
      await sql`select refunded_cents, round(total * 100)::int as total from orders where id = ${cancelledId}`;
    assert.equal(cancelled.refunded_cents, cancelled.total, 'the refunded amount is recorded');
    assert.ok(paymentIntentId);
  });
});

// --- Refunds made in Stripe (charge.refunded)

const refundedEvent = (chargeId: string) => ({
  id: `evt_test_${randomBytes(8).toString('hex')}`,
  object: 'event',
  type: 'charge.refunded',
  data: { object: { id: chargeId, object: 'charge' } },
});

const chargeOf = async (paymentIntentId: string) =>
  (await stripe.paymentIntents.retrieve(paymentIntentId)).latest_charge as string;

describe('refunds made in Stripe', () => {
  let R: Awaited<ReturnType<typeof createUser>>;

  before(async () => {
    R = await createUser('refunds');
    createdUserIds.push(R.id);
  });

  const orderRow = async (orderId: string) =>
    (
      await sql`select status, refunded_cents, payment_info->>'refund_id' as refund_id from orders where id = ${orderId}`
    )[0];
  const orderEvents = async (orderId: string) =>
    (
      await sql`select action, actor_email from admin_events where entity_id = ${orderId} order by created_at`
    ).map((event) => [event.action, event.actor_email]);

  it('ignores refunds of charges Stripe does not know', async () => {
    const response = await sendWebhook(refundedEvent('ch_000000000000000000000000'));
    assert.equal(response.status, 200);
    assert.equal(response.data.outcome, 'not a payment from this store');
  });

  it('a mis-signed refund event changes nothing', async () => {
    const { orderId, paymentIntentId } = await placeOrder(R, 1);
    const response = await sendWebhook(refundedEvent(await chargeOf(paymentIntentId)), false);
    assert.equal(response.status, 400);
    assert.equal((await orderRow(orderId)).status, 'processing');
  });

  it('an event for a charge that was not refunded changes nothing', async () => {
    const { orderId, paymentIntentId } = await placeOrder(R, 1);
    const response = await sendWebhook(refundedEvent(await chargeOf(paymentIntentId)));
    assert.equal(response.data.outcome, 'nothing refunded');
    assert.deepEqual(await orderEvents(orderId), []);
  });

  it('a full refund cancels a processing order, restocks and records it once', async () => {
    const before = await stockOf(CHEAP.id);
    const { orderId, paymentIntentId } = await placeOrder(R, 2);
    const refund = await stripe.refunds.create({ payment_intent: paymentIntentId });
    const charge = await chargeOf(paymentIntentId);

    const first = await sendWebhook(refundedEvent(charge));
    assert.equal(first.status, 200, JSON.stringify(first.data));
    assert.equal(first.data.outcome, 'order cancelled');
    const again = await sendWebhook(refundedEvent(charge));
    assert.equal(again.data.outcome, 'refund already recorded');

    const row = await orderRow(orderId);
    assert.equal(row.status, 'cancelled');
    assert.equal(row.refund_id, refund.id);
    assert.equal(row.refunded_cents, 2 * CHEAP.cents + 800);
    assert.equal(await stockOf(CHEAP.id), before, 'restocked exactly once');
    assert.deepEqual(await orderEvents(orderId), [
      ['order.cancel', 'stripe'],
      ['order.refund', 'stripe'],
    ]);
    const ref = orderId.slice(0, 8).toUpperCase();
    const subjects = (await emailsTo(R.email, orderId, { atLeast: 2 })).map((e) => e.subject);
    assert.deepEqual(subjects, [`Your order ${ref}`, `Order ${ref} was cancelled`]);
  });

  it('a full refund after shipping marks the order refunded without restocking', async () => {
    const { orderId, paymentIntentId } = await placeOrder(R, 1);
    assert.equal((await setStatus(ADMIN.client, orderId, 'shipped')).status, 200);
    const shippedStock = await stockOf(CHEAP.id);
    await stripe.refunds.create({ payment_intent: paymentIntentId });

    const response = await sendWebhook(refundedEvent(await chargeOf(paymentIntentId)));
    assert.equal(response.data.outcome, 'order refunded');
    assert.equal((await orderRow(orderId)).status, 'refunded');
    assert.equal(await stockOf(CHEAP.id), shippedStock, 'returns are restocked by hand');
    assert.deepEqual((await orderEvents(orderId)).slice(1), [
      ['order.return', 'stripe'],
      ['order.refund', 'stripe'],
    ]);
    const emails = await emailsTo(R.email, orderId, { atLeast: 2 });
    assert.match(emails.at(-1)!.subject, /has been refunded$/);
  });

  it('a partial refund is recorded once and leaves the status alone', async () => {
    const { orderId, paymentIntentId } = await placeOrder(R, 1);
    await stripe.refunds.create({ payment_intent: paymentIntentId, amount: 500 });
    const charge = await chargeOf(paymentIntentId);
    const first = await sendWebhook(refundedEvent(charge));
    assert.equal(first.data.outcome, 'partial refund noted');
    const again = await sendWebhook(refundedEvent(charge));
    assert.equal(again.data.outcome, 'partial refund already noted');

    const row = await orderRow(orderId);
    assert.equal(row.status, 'processing');
    assert.equal(row.refund_id, null);
    assert.equal(row.refunded_cents, 500);
    assert.deepEqual(await orderEvents(orderId), [['order.partial_refund', 'stripe']]);

    // The rest refunded later: the order then counts as refunded in full.
    await stripe.refunds.create({ payment_intent: paymentIntentId });
    const rest = await sendWebhook(refundedEvent(charge));
    assert.equal(rest.data.outcome, 'order cancelled');
    assert.equal((await orderRow(orderId)).refunded_cents, CHEAP.cents + 800);
  });

  it('a payment refunded before it was recorded never becomes an order', async () => {
    const before = await stockOf(CHEAP.id);
    const intent = await R.client.json('POST', '/api/create-payment-intent', {
      shipping_address: SHIPPING,
      items: [{ variant_id: v(CHEAP.id), quantity: 1 }],
    });
    const id = piId(intent.data!.clientSecret);
    await pay(id);
    await stripe.refunds.create({ payment_intent: id });

    const browser = await R.client.json('POST', '/api/orders', { payment_intent_id: id });
    assert.equal(browser.status, 409);
    assert.equal(browser.data!.code, 'PAYMENT_REFUNDED');
    const webhook = await sendWebhook(succeededEvent(id, { userId: R.id }));
    assert.equal(webhook.data.outcome, 'PAYMENT_REFUNDED');
    const [count] =
      await sql`select count(*)::int as n from orders where stripe_payment_intent_id = ${id}`;
    assert.equal(count.n, 0);
    assert.equal(await stockOf(CHEAP.id), before);
  });

  it('refunds a shipped order in full with a reason, without restocking, once', async () => {
    const { orderId, paymentIntentId } = await placeOrder(R, 1);
    assert.equal((await setStatus(ADMIN.client, orderId, 'shipped')).status, 200);
    const stockShipped = await stockOf(CHEAP.id);
    const refundBody = { status: 'refunded', reason: 'Arrived damaged' };
    const url = `/api/admin/orders/${orderId}`;

    const noReason = await setStatus(ADMIN.client, orderId, 'refunded');
    assert.equal(noReason.status, 400);
    assert.ok(noReason.data!.fields.reason);
    assert.equal((await R.client.json('PATCH', url, refundBody)).status, 403);

    const refunded = await ADMIN.client.json('PATCH', url, refundBody);
    assert.equal(refunded.status, 200, JSON.stringify(refunded.data));
    assert.equal((await ADMIN.client.json('PATCH', url, refundBody)).status, 409, 'once');

    const row = await orderRow(orderId);
    assert.equal(row.status, 'refunded');
    assert.equal(row.refunded_cents, CHEAP.cents + 800);
    assert.equal(await stockOf(CHEAP.id), stockShipped, 'returns are restocked by hand');
    const refunds = await stripe.refunds.list({ payment_intent: paymentIntentId });
    assert.equal(refunds.data.length, 1);
    assert.equal(refunds.data[0].amount, CHEAP.cents + 800);
    const [returned] =
      await sql`select reason from admin_events where entity_id = ${orderId} and action = 'order.return'`;
    assert.equal(returned.reason, 'Arrived damaged');

    // Stripe's echo of the studio's own refund changes nothing.
    const echo = await sendWebhook(refundedEvent(await chargeOf(paymentIntentId)));
    assert.equal(echo.data.outcome, 'refund already recorded');
  });

  it('tracking is changed only by an admin, only once shipped, and reaches the customer', async () => {
    const { orderId } = await placeOrder(R, 1);
    const url = `/api/admin/orders/${orderId}/tracking`;
    const body = { carrier: 'UPS', tracking_number: '1Z999AA10123456784', notify: false };

    assert.equal((await anon.json('POST', url, body)).status, 401);
    assert.equal((await R.client.json('POST', url, body)).status, 403);
    assert.equal((await ADMIN.client.json('POST', url, body)).status, 409, 'not shipped yet');
    const bad = await ADMIN.client.json('POST', url, { tracking_number: '<script>' });
    assert.equal(bad.status, 400);
    const extra = await ADMIN.client.json('POST', url, { ...body, status: 'delivered' });
    assert.equal(extra.status, 400);

    const shipped = await ADMIN.client.json('PATCH', `/api/admin/orders/${orderId}`, {
      status: 'shipped',
      carrier: 'USPS',
      tracking_number: '9400100000000000000000',
      notify: false,
    });
    assert.equal(shipped.status, 200);
    const [stamped] =
      await sql`select carrier, tracking_number, shipped_at from orders where id = ${orderId}`;
    assert.equal(stamped.carrier, 'USPS');
    assert.equal(stamped.tracking_number, '9400100000000000000000');
    assert.ok(stamped.shipped_at);

    assert.equal((await ADMIN.client.json('POST', url, body)).status, 201);
    const seen = await R.client.json('GET', `/api/orders/${orderId}`);
    assert.equal(seen.status, 200);
    assert.deepEqual(seen.data!.order.tracking, { carrier: 'UPS', number: '1Z999AA10123456784' });
    const [corrected] = await sql`
      select actor_id, changes from admin_events
      where entity_id = ${orderId} and action = 'order.tracking'`;
    assert.equal(corrected.actor_id, ADMIN.id);
    assert.equal(corrected.changes.previous, 'USPS 9400100000000000000000');
    assert.equal(corrected.changes.notified, false);
  });
});

// --- Back-in-stock alerts

describe('stock alerts', () => {
  let W: Awaited<ReturnType<typeof createUser>>;

  before(async () => {
    W = await createUser('stock-alert');
    createdUserIds.push(W.id);
  });

  const alertUrl = (productId: string) =>
    `/api/products/${productId}/stock-alert?variant=${v(productId)}`;
  /** Brings LAST_UNIT to `stock` through the studio's Add/Remove stock. */
  const restock = async (stock: number) => {
    const delta = stock - (await stockOf(LAST_UNIT));
    if (delta === 0) return { status: 200 };
    return ADMIN.client.json('POST', `/api/admin/variants/${v(LAST_UNIT)}/stock`, {
      operation: delta > 0 ? 'add' : 'remove',
      quantity: Math.abs(delta),
      reason: 'test restock',
    });
  };

  it('requires a session and a real product', async () => {
    assert.equal((await anon.json('POST', alertUrl(LAST_UNIT))).status, 401);
    assert.equal((await W.client.json('POST', alertUrl(randomUUID()))).status, 404);
    assert.equal((await W.client.json('POST', alertUrl('nope'))).status, 404);
  });

  it('emails a waiting customer once when the piece is restocked', async () => {
    await restock(0);
    assert.equal((await W.client.json('POST', alertUrl(LAST_UNIT))).data!.subscribed, true);
    assert.equal((await W.client.json('GET', alertUrl(LAST_UNIT))).data!.subscribed, true);

    const since = Date.now();
    assert.equal((await restock(2)).status, 200);
    const emails = await emailsTo(W.email, `/products/${SLUG[LAST_UNIT]}`, { since });
    assert.equal(emails.length, 1);
    assert.match(emails[0].subject, /is back$/);
    assert.equal((await W.client.json('GET', alertUrl(LAST_UNIT))).data!.subscribed, false);

    await restock(3);
    await new Promise((resolve) => setTimeout(resolve, 1500));
    assert.equal((await emailsTo(W.email, `/products/${SLUG[LAST_UNIT]}`, { since })).length, 1);
    await restock(0);
  });

  it('can be withdrawn', async () => {
    await W.client.json('POST', alertUrl(LAST_UNIT));
    assert.equal((await W.client.json('DELETE', alertUrl(LAST_UNIT))).data!.subscribed, false);
    assert.equal((await W.client.json('GET', alertUrl(LAST_UNIT))).data!.subscribed, false);
  });
});

// --- Reviews: verified buyers only

describe('reviews', () => {
  let R: Awaited<ReturnType<typeof createUser>>;
  let S: Awaited<ReturnType<typeof createUser>>;
  const reviewsUrl = () => `/api/products/${CHEAP.id}/reviews`;

  before(async () => {
    R = await createUser('reviewer');
    S = await createUser('not-a-buyer');
    createdUserIds.push(R.id, S.id);
  });

  it('opens only once the reviewer’s order is delivered', async () => {
    const review = { rating: 5, comment: 'Lovely weight.' };
    assert.equal((await anon.json('PUT', reviewsUrl(), review)).status, 401);
    assert.equal((await S.client.json('PUT', reviewsUrl(), review)).status, 403, 'never bought');

    const { orderId } = await placeOrder(R, 1);
    assert.equal((await R.client.json('PUT', reviewsUrl(), review)).status, 403, 'processing');
    assert.equal((await R.client.json('GET', reviewsUrl())).data!.canReview, false);
    await setStatus(ADMIN.client, orderId, 'shipped');
    await setStatus(ADMIN.client, orderId, 'delivered');

    assert.equal((await R.client.json('GET', reviewsUrl())).data!.canReview, true);
    assert.equal((await R.client.json('PUT', reviewsUrl(), review)).status, 200);
  });

  it('validates the rating and keeps one review per customer', async () => {
    for (const rating of [0, 6, 4.5, '5', null]) {
      const response = await R.client.json('PUT', reviewsUrl(), { rating, comment: '' });
      assert.equal(response.status, 400, `rating ${rating}`);
    }
    assert.equal((await R.client.json('PUT', reviewsUrl(), { rating: 3 })).status, 200);

    const listed = await anon.json('GET', reviewsUrl());
    const mine = listed.data!.reviews.filter((r: { author: string }) => r.author === 'Security');
    assert.equal(mine.length, 1, 'replaced, not duplicated');
    assert.equal(mine[0].rating, 3);
    assert.equal(listed.data!.canReview, false);
    assert.equal(listed.data!.canModerate, false);
    assert.ok(!('userId' in mine[0]), 'no account ids in public reviews');
  });

  it('only the author or an administrator can remove a review', async () => {
    const { reviews } = (await anon.json('GET', reviewsUrl())).data!;
    const target = reviews.find((r: { author: string }) => r.author === 'Security');

    assert.equal((await S.client.json('DELETE', reviewsUrl())).status, 404, 'has none of its own');
    const forged = await S.client.json('DELETE', `${reviewsUrl()}?review=${target.id}`);
    assert.equal(forged.status, 403);

    const removed = await ADMIN.client.json('DELETE', `${reviewsUrl()}?review=${target.id}`);
    assert.equal(removed.status, 200);
    assert.equal((await R.client.json('DELETE', reviewsUrl())).status, 404, 'already gone');
  });
});

// --- Variants, slugs and the product lifecycle (migration 0006)

describe('variants and product lifecycle', () => {
  let K: Awaited<ReturnType<typeof createUser>>;
  const lamp = { id: randomUUID(), slug: `sec-${RUN}-lamp`, name: `Sec Lamp ${RUN}` };
  const length = { short: randomUUID(), long: randomUUID(), retired: randomUUID() };
  const archived = { id: randomUUID(), slug: `sec-${RUN}-archived`, variant: randomUUID() };
  const draft = { id: randomUUID(), slug: `sec-${RUN}-draft`, variant: randomUUID() };

  const variantStock = async (id: string) =>
    (await sql`select stock from product_variants where id = ${id}`)[0].stock as number;

  before(async () => {
    K = await createUser('variants');
    createdUserIds.push(K.id);
    const [category] = await sql`select id from categories order by name limit 1`;
    const insertPiece = (id: string, name: string, slug: string, status: string, option?: string) =>
      sql`insert into products (id, name, slug, status, option1_name, imageurl, category_id)
          values (${id}, ${name}, ${slug}, ${status}, ${option ?? null}, '/sample/placeholder.webp', ${category.id})`;
    await insertPiece(lamp.id, lamp.name, lamp.slug, 'active', 'Length');
    await insertPiece(archived.id, `Sec Archived ${RUN}`, archived.slug, 'archived');
    await insertPiece(draft.id, `Sec Draft ${RUN}`, draft.slug, 'draft');
    testProductIds.push(lamp.id, archived.id, draft.id);
    await sql`insert into product_variants (id, product_id, option1_value, price, stock, is_active, position) values
      (${length.short}, ${lamp.id}, '40 cm', 30.00, 2, true, 0),
      (${length.long}, ${lamp.id}, '45 cm', 35.00, 0, true, 1),
      (${length.retired}, ${lamp.id}, '50 cm', 1.00, 5, false, 2),
      (${archived.variant}, ${archived.id}, null, 20.00, 5, true, 0),
      (${draft.variant}, ${draft.id}, null, 20.00, 5, true, 0)`;
  });

  const checkout = (variantId: string, quantity = 1) =>
    K.client.json('POST', '/api/create-payment-intent', {
      shipping_address: SHIPPING,
      items: [{ variant_id: variantId, quantity }],
    });

  it('charges the chosen variant’s own price', async () => {
    const response = await checkout(length.short);
    assert.equal(response.status, 200);
    const pi = await stripe.paymentIntents.retrieve(piId(response.data!.clientSecret));
    assert.equal(pi.amount, 3000 + 800);
    assert.equal(pi.metadata.lines_format, 'v1');
    assert.ok(pi.metadata.lines_0.startsWith(length.short));
  });

  it('refuses a sold-out or retired variant, and drafts and archived pieces', async () => {
    assert.equal((await checkout(length.long)).status, 409, 'sold out');
    assert.equal((await checkout(length.retired)).status, 400, 'retired variant');
    assert.equal((await checkout(archived.variant)).status, 400, 'archived piece');
    assert.equal((await checkout(draft.variant)).status, 400, 'draft piece');
    for (const variantId of [length.retired, archived.variant, draft.variant]) {
      const cart = await K.client.json('POST', '/api/cart', { variant_id: variantId });
      assert.equal(cart.status, 404, `cart ${variantId}`);
    }
  });

  it('records the piece as named and priced at purchase, whatever happens to it later', async () => {
    const intent = await checkout(length.short);
    const id = piId(intent.data!.clientSecret);
    await pay(id);
    const order = await K.client.json('POST', '/api/orders', { payment_intent_id: id });
    assert.equal(order.status, 201);
    assert.equal(await variantStock(length.short), 1, 'the variant’s stock is decremented');

    await sql`update products set name = 'Renamed' where id = ${lamp.id}`;
    await sql`update product_variants set price = 99.00, option1_value = '41 cm' where id = ${length.short}`;
    const { data } = await K.client.json('GET', `/api/orders/${order.data!.order.id}`);
    const [item] = data!.order.items;
    assert.deepEqual(
      [item.product.name, item.variant, item.price, data!.order.customer_email],
      [lamp.name, '40 cm', 30, K.email]
    );
    await sql`update products set name = ${lamp.name} where id = ${lamp.id}`;
    await sql`update product_variants set price = 30.00, option1_value = '40 cm' where id = ${length.short}`;
  });

  it('serves a piece at its slug and redirects its old id link permanently', async () => {
    assert.equal((await fetch(`${BASE}/products/${lamp.slug}`)).status, 200);
    const old = await fetch(`${BASE}/products/${lamp.id}`, { redirect: 'manual' });
    assert.equal(old.status, 308);
    assert.equal(new URL(old.headers.get('location')!, BASE).pathname, `/products/${lamp.slug}`);
  });

  it('keeps an archived piece’s page, unbuyable and out of search; drafts are not found', async () => {
    const page = await fetch(`${BASE}/products/${archived.slug}`);
    assert.equal(page.status, 200);
    const html = await page.text();
    assert.match(html, /No longer available/);
    assert.match(html, /name="robots" content="noindex/);
    assert.doesNotMatch(html, /Add to bag/);
    assert.equal((await fetch(`${BASE}/products/${draft.slug}`)).status, 404);
    assert.equal((await fetch(`${BASE}/products/${draft.id}`, { redirect: 'manual' })).status, 404);
  });

  it('deleting an account keeps its orders and reviews, detached from the account', async () => {
    const leaving = await createUser('leaving');
    const { orderId } = await placeOrder(leaving, 1);
    await setStatus(ADMIN.client, orderId, 'shipped');
    await setStatus(ADMIN.client, orderId, 'delivered');
    const review = { rating: 4, comment: `Kept ${RUN}` };
    const reviewsUrl = `/api/products/${CHEAP.id}/reviews`;
    assert.equal((await leaving.client.json('PUT', reviewsUrl, review)).status, 200);

    await sql`delete from profiles where id = ${leaving.id}`;
    const [order] = await sql`select user_id, customer_email from orders where id = ${orderId}`;
    assert.deepEqual({ ...order }, { user_id: null, customer_email: leaving.email });
    assert.equal(
      (await sql`select 1 from user_credentials where user_id = ${leaving.id}`).length,
      0
    );
    assert.equal((await leaving.client.json('GET', '/api/me')).status, 401);
    const { reviews } = (await anon.json('GET', reviewsUrl)).data!;
    const kept = reviews.find((r: { comment: string }) => r.comment === review.comment);
    assert.equal(kept?.author, 'A customer');
  });

  it('a collection that still has pieces cannot be deleted', async () => {
    const [category] =
      await sql`insert into categories (name, slug) values (${`Sec ${RUN}`}, ${`sec-${RUN}`}) returning id`;
    testCategoryIds.push(category.id);
    const piece = randomUUID();
    testProductIds.push(piece);
    await sql`insert into products (id, name, slug, imageurl, category_id)
              values (${piece}, 'Sec piece', ${`sec-${RUN}-piece`}, '/sample/placeholder.webp', ${category.id})`;
    await assert.rejects(sql`delete from categories where id = ${category.id}`, /foreign key/);
  });
});

// --- Studio: product management (Checkpoint 2)

describe('studio access', () => {
  const pages = [
    '/admin',
    '/admin/products',
    '/admin/products/new',
    `/admin/products/${randomUUID()}`,
  ];

  it('sends visitors to sign in, shows customers nothing, lets administrators in', async () => {
    for (const path of pages) {
      const visitor = await new Client().page(path);
      assert.equal(visitor.status, 307, `visitor ${path}`);
      assert.match(visitor.headers.get('location') ?? '', /\/auth\?redirectTo=/);
      assert.equal((await B.client.page(path)).status, 404, `customer ${path}`);
    }
    assert.equal((await ADMIN.client.page('/admin')).status, 200);
    assert.equal((await ADMIN.client.page('/admin/products')).status, 200);
    assert.equal(
      (await ADMIN.client.page('/admin/dashboard')).status,
      308,
      'old address redirects'
    );
  });

  it('ignores roles claimed by the browser', async () => {
    const forged = await B.client.json('POST', '/api/admin/products', {
      name: 'Forged',
      variants: [{ price: 1 }],
      role: 'admin',
      isAdmin: true,
    });
    assert.equal(forged.status, 403);
    const garbage = new Client();
    garbage.jar.set('authjs.session-token', 'eyJhbGciOiJub25lIn0.eyJyb2xlIjoiYWRtaW4ifQ.');
    assert.equal((await garbage.json('POST', '/api/admin/products', {})).status, 401);
    assert.equal((await garbage.page('/admin')).status, 307);
  });

  it('tells a signed-in customer the studio is not for them, still as a 404', async () => {
    const response = await B.client.page('/admin/orders');
    assert.equal(response.status, 404);
    assert.match(await response.text(), /The studio is for the .+ team/);
    const visitor = await anon.page('/no-such-page');
    assert.equal(visitor.status, 404);
    assert.doesNotMatch(await visitor.text(), /The studio is for/);
    // A signed-in customer elsewhere in the shop gets the storefront 404, whatever headers they send.
    const forged = await B.client.page('/no-such-page', { 'x-store-path': '/admin' });
    assert.equal(forged.status, 404);
    assert.doesNotMatch(await forged.text(), /The studio is for/);
    // An administrator following a stale studio link gets a plain 404, not the refusal.
    const stale = await ADMIN.client.page(`/admin/orders/${randomUUID()}`);
    assert.equal(stale.status, 404);
    assert.doesNotMatch(await stale.text(), /The studio is for/);
  });

  it('contact messages: only administrators read or mark them, each change logged once', async () => {
    const [message] = await sql`
      insert into contact_messages (name, email, message)
      values ('Sec Inbox', ${`inbox-${RUN}@store.test`}, 'A question about sizing, please.')
      returning id`;
    const [signup] = await sql`
      insert into contact_messages (kind, name, email, message)
      values ('newsletter', 'Newsletter signup', ${`news-${RUN}@store.test`}, 'Newsletter signup')
      returning id`;
    try {
      const url = `/api/admin/messages/${message.id}`;
      assert.equal((await anon.json('PATCH', url, { handled: true })).status, 401);
      assert.equal((await B.client.json('PATCH', url, { handled: true })).status, 403);
      assert.equal((await ADMIN.client.json('PATCH', url, { handled: 'yes' })).status, 400);
      assert.equal(
        (await ADMIN.client.json('PATCH', url, { handled: true, note: 'x' })).status,
        400,
        'unknown fields are refused'
      );
      assert.equal(
        (await ADMIN.client.json('PATCH', `/api/admin/messages/${randomUUID()}`, { handled: true }))
          .status,
        404
      );
      assert.equal(
        (await ADMIN.client.json('PATCH', `/api/admin/messages/${signup.id}`, { handled: true }))
          .status,
        404,
        'newsletter sign-ups are not inbox messages'
      );

      assert.equal((await ADMIN.client.json('PATCH', url, { handled: true })).status, 200);
      assert.equal((await ADMIN.client.json('PATCH', url, { handled: true })).status, 200);
      assert.equal((await ADMIN.client.json('PATCH', url, { handled: false })).status, 200);
      const events = await sql`
        select action, actor_id from admin_events where entity_id = ${message.id} order by created_at`;
      assert.deepEqual(
        events.map((event) => event.action),
        ['contact.handled', 'contact.reopened'],
        'repeating a state records nothing'
      );
      assert.ok(events.every((event) => event.actor_id === ADMIN.id));

      const page = await ADMIN.client.page('/admin/messages');
      assert.equal(page.status, 200);
      const inbox = await page.text();
      assert.match(inbox, /A question about sizing/);
      assert.ok(!inbox.includes(`news-${RUN}@store.test`), 'sign-ups have their own tab');
      const signups = await (await ADMIN.client.page('/admin/messages?show=newsletter')).text();
      assert.ok(signups.includes(`news-${RUN}@store.test`));
      assert.equal((await B.client.page('/admin/messages')).status, 404);
    } finally {
      await sql`delete from admin_events where entity_id in (${message.id}, ${signup.id})`;
      await sql`delete from contact_messages where id in (${message.id}, ${signup.id})`;
    }
  });

  it('a signed-out (revoked) administrator session loses the studio at once', async () => {
    const admin = await createUser('admin-revoked');
    createdUserIds.push(admin.id);
    await sql`insert into user_roles (user_id, role_id) select ${admin.id}, id from roles where name = 'admin'`;
    const copied = admin.client.clone();
    assert.equal((await copied.page('/admin')).status, 200);
    await admin.client.signOut();
    assert.equal((await copied.page('/admin')).status, 307);
    const write = await copied.json('POST', `/api/admin/variants/${v(CHEAP.id)}/stock`, {
      operation: 'add',
      quantity: 1,
      reason: 'should fail',
    });
    assert.equal(write.status, 401);
  });
});

describe('studio products', () => {
  /** The editor's PATCH body for a product as stored now, with `changes` applied. */
  async function editBody(productId: string, changes: Record<string, unknown> = {}) {
    const [p] = await sql`
      select name, slug, status, description, seo_title, seo_description, category_id,
        is_featured, option1_name, option2_name,
        to_char(updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as updated_at
      from products where id = ${productId}`;
    const variants = await sql`
      select id, option1_value, option2_value, sku, price, is_active
      from product_variants where product_id = ${productId} order by position, created_at`;
    return {
      name: p.name,
      slug: p.slug,
      status: p.status,
      description: p.description ?? '',
      seo_title: p.seo_title ?? '',
      seo_description: p.seo_description ?? '',
      category_id: p.category_id,
      is_featured: p.is_featured ?? false,
      options: [p.option1_name, p.option2_name].filter(Boolean),
      variants: variants.map((row) => ({
        id: row.id,
        option1: row.option1_value,
        option2: row.option2_value,
        sku: row.sku ?? '',
        price: row.price,
        is_active: row.is_active,
      })),
      updated_at: p.updated_at,
      ...changes,
    };
  }

  const create = async (body: Record<string, unknown>) => {
    const response = await ADMIN.client.json('POST', '/api/admin/products', body);
    if (response.status === 201) testProductIds.push(response.data!.product.id);
    return response;
  };
  const edit = (id: string, body: unknown) =>
    ADMIN.client.json('PATCH', `/api/admin/products/${id}`, body);
  const eventsFor = (id: string) =>
    sql`select action, changes, reason, actor_id from admin_events where entity_id = ${id} or changes->>'product_id' = ${id} order by created_at`;

  let piece: { id: string; slug: string };

  it('creates a draft with options and variants, a generated slug and an activity record', async () => {
    const response = await create({
      name: `Studio Strand ${RUN}`,
      options: ['Length'],
      variants: [
        { option1: '40 cm', price: '30', stock: 4, sku: `SEC-${RUN}-40` },
        { option1: '45 cm', price: '35.50', stock: 0 },
      ],
    });
    assert.equal(response.status, 201, JSON.stringify(response.data));
    piece = response.data!.product;
    assert.equal(piece.slug, `studio-strand-${RUN}`);
    const [row] = await sql`select status, option1_name from products where id = ${piece.id}`;
    assert.deepEqual({ ...row }, { status: 'draft', option1_name: 'Length' });
    const variants =
      await sql`select price, stock from product_variants where product_id = ${piece.id} order by position`;
    assert.deepEqual(
      variants.map((v) => [v.price, v.stock]),
      [
        ['30.00', 4],
        ['35.50', 0],
      ]
    );
    const [event] = await eventsFor(piece.id);
    assert.equal(event.action, 'product.create');
    assert.equal(event.actor_id, ADMIN.id);

    const again = await create({ name: `Studio Strand ${RUN}`, variants: [{ price: 1 }] });
    assert.equal(again.data!.product.slug, `studio-strand-${RUN}-2`, 'slug collision');
  });

  it('rejects invalid prices, stock, unknown fields and a taken slug or SKU', async () => {
    const bad = async (body: Record<string, unknown>, field: string, status = 400) => {
      const response = await create({ name: `Bad ${RUN}`, variants: [{ price: 5 }], ...body });
      assert.equal(response.status, status, JSON.stringify(response.data));
      assert.ok(response.data!.fields?.[field], `${field}: ${JSON.stringify(response.data)}`);
    };
    await bad({ variants: [{ price: '-1' }] }, 'variants.0.price');
    await bad({ variants: [{ price: '0' }] }, 'variants.0.price');
    await bad({ variants: [{ price: '1.999' }] }, 'variants.0.price');
    await bad({ variants: [{ price: 5, stock: -3 }] }, 'variants.0.stock');
    await bad({ variants: [{ price: 5, stock: 2.5 }] }, 'variants.0.stock');
    await bad({ imageurl: 'https://evil.example/x.jpg' }, '_');
    await bad({ slug: piece.slug }, 'slug', 409);
    await bad({ variants: [{ price: 5, sku: `SEC-${RUN}-40` }] }, 'variants', 409);
  });

  it('refuses a stale edit without changing anything', async () => {
    const body = await editBody(piece.id, { name: `Studio Strand ${RUN} (renamed)` });
    assert.equal((await edit(piece.id, body)).status, 200);
    const stale = await edit(piece.id, { ...body, name: 'Overwritten' });
    assert.equal(stale.status, 409);
    assert.equal(stale.data!.code, 'STALE');
    const [row] = await sql`select name from products where id = ${piece.id}`;
    assert.equal(row.name, `Studio Strand ${RUN} (renamed)`);
  });

  it('records each change, refuses stock on saved variants and requires every variant', async () => {
    const body = await editBody(piece.id);
    body.variants[0].price = '32.00';
    assert.equal((await edit(piece.id, body)).status, 200);
    const events = await eventsFor(piece.id);
    const update = events.filter((e) => e.action === 'product.update').pop()!;
    assert.deepEqual(Object.values(update.changes.variants)[0], { price: ['30.00', '32.00'] });

    const withStock = await editBody(piece.id);
    (withStock.variants[0] as Record<string, unknown>).stock = 999;
    assert.equal((await edit(piece.id, withStock)).status, 400);

    const missing = await editBody(piece.id);
    missing.variants = missing.variants.slice(1);
    assert.equal((await edit(piece.id, missing)).status, 400);
    assert.equal((await edit(piece.id, { ...(await editBody(piece.id)), owner: 'x' })).status, 400);
  });

  it('publishes with a collection, then locks the slug and never returns to draft', async () => {
    const noCollection = await edit(
      piece.id,
      await editBody(piece.id, { status: 'active', category_id: null })
    );
    assert.equal(noCollection.status, 400);
    const published = await edit(
      piece.id,
      await editBody(piece.id, { status: 'active', category_id: CATEGORY })
    );
    assert.equal(published.status, 200);
    assert.equal(
      (await eventsFor(piece.id)).filter((e) => e.action === 'product.publish').length,
      1
    );
    assert.equal((await fetch(`${BASE}/products/${piece.slug}`)).status, 200);

    const slugChange = await edit(piece.id, await editBody(piece.id, { slug: `moved-${RUN}` }));
    assert.equal(slugChange.status, 409);
    assert.ok(slugChange.data!.fields.slug);
    const toDraft = await edit(piece.id, await editBody(piece.id, { status: 'draft' }));
    assert.equal(toDraft.status, 409);
  });

  it('adjusts stock atomically, with a reason, never below zero', async () => {
    const [variant] =
      await sql`select id from product_variants where product_id = ${piece.id} order by position limit 1`;
    const adjust = (operation: string, quantity: number, reason = 'counted the drawer') =>
      ADMIN.client.json('POST', `/api/admin/variants/${variant.id}/stock`, {
        operation,
        quantity,
        reason,
      });
    const stock = async () =>
      (await sql`select stock from product_variants where id = ${variant.id}`)[0].stock as number;

    assert.equal((await adjust('add', 1, '')).status, 400, 'reason required');
    assert.equal((await adjust('add', 0)).status, 400);
    assert.equal((await adjust('set', 5)).status, 400);
    assert.equal((await adjust('add', 2)).status, 200);
    assert.equal(await stock(), 6);
    const tooMany = await adjust('remove', 7);
    assert.equal(tooMany.status, 409);
    assert.equal(await stock(), 6, 'nothing removed');

    const before = (await eventsFor(piece.id)).length;
    const races = await Promise.all(Array.from({ length: 10 }, () => adjust('remove', 1, 'race')));
    assert.equal(races.filter((r) => r.status === 200).length, 6);
    assert.equal(races.filter((r) => r.status === 409).length, 4);
    assert.equal(await stock(), 0, 'never negative');
    const logged = (await eventsFor(piece.id)).slice(before);
    assert.equal(logged.length, 6, 'one record per change, none for refusals');
    assert.ok(logged.every((e) => e.action === 'inventory.remove' && e.reason === 'race'));

    const checkout = await B.client.json('POST', '/api/create-payment-intent', {
      shipping_address: SHIPPING,
      items: [{ variant_id: variant.id, quantity: 1 }],
    });
    assert.equal(checkout.status, 409, 'checkout still refuses what is not in stock');
  });

  it('deletes a never-ordered piece, but keeps an ordered one and its history', async () => {
    const draft = await create({ name: `Studio Delete ${RUN}`, variants: [{ price: 2 }] });
    const deleted = await ADMIN.client.json(
      'DELETE',
      `/api/admin/products/${draft.data!.product.id}`
    );
    assert.equal(deleted.status, 200);
    assert.equal(
      (await sql`select 1 from products where id = ${draft.data!.product.id}`).length,
      0
    );
    assert.equal((await eventsFor(draft.data!.product.id)).at(-1)!.action, 'product.delete');

    const buyer = await createUser('delete-buyer');
    createdUserIds.push(buyer.id);
    await placeOrder(buyer, 1); // CHEAP now has an order, whatever ran before
    const ordered = await ADMIN.client.json('DELETE', `/api/admin/products/${CHEAP.id}`);
    assert.equal(ordered.status, 409);
    assert.equal(ordered.data!.code, 'HAS_ORDERS');
    assert.equal((await sql`select 1 from products where id = ${CHEAP.id}`).length, 1);
    assert.equal(
      (await ADMIN.client.json('DELETE', `/api/admin/products/${randomUUID()}`)).status,
      404
    );
  });

  it('archiving an ordered piece stops sales and keeps its orders intact', async () => {
    const buyer = await createUser('archive-buyer');
    createdUserIds.push(buyer.id);
    // A dedicated piece, so archiving it does not disturb the shared fixtures.
    const sold = await create({
      name: `Studio Archive ${RUN}`,
      status: 'active',
      category_id: CATEGORY,
      variants: [{ price: 12, stock: 3 }],
    });
    const soldId = sold.data!.product.id;
    const [variant] = await sql`select id from product_variants where product_id = ${soldId}`;
    const buy = () =>
      buyer.client.json('POST', '/api/create-payment-intent', {
        shipping_address: SHIPPING,
        items: [{ variant_id: variant.id, quantity: 1 }],
      });
    const intent = piId((await buy()).data!.clientSecret);
    await pay(intent);
    const order = await buyer.client.json('POST', '/api/orders', { payment_intent_id: intent });
    assert.equal(order.status, 201);

    assert.equal((await ADMIN.client.json('DELETE', `/api/admin/products/${soldId}`)).status, 409);
    const archived = await edit(
      soldId,
      await editBody(soldId, { status: 'archived', name: 'Renamed later' })
    );
    assert.equal(archived.status, 200);
    assert.equal((await buy()).status, 400, 'archived pieces cannot be bought');

    const recorded = (await buyer.client.json('GET', `/api/orders/${order.data!.order.id}`)).data!
      .order;
    assert.equal(
      recorded.items[0].product.name,
      `Studio Archive ${RUN}`,
      'snapshot, not the new name'
    );
    assert.equal(recorded.items[0].price, 12);
  });
});

// --- Studio: images and collections (Checkpoint 3)

const STORAGE = Boolean(process.env.R2_BUCKET_NAME || process.env.LOCAL_MEDIA_DIR);
const NO_STORAGE = STORAGE ? false : 'Image storage is not configured (R2_* or LOCAL_MEDIA_DIR)';

/** A stored image URL (/media/...) on the server under test. */
const media = (url: string) => new URL(url, BASE).toString();

/** A multipart body with one `file` field (and optional extra fields). */
function imageForm(bytes: Buffer, name: string, type: string, extra: Record<string, string> = {}) {
  const form = new FormData();
  form.append('file', new Blob([new Uint8Array(bytes)], { type }), name);
  for (const [key, value] of Object.entries(extra)) form.append(key, value);
  return form;
}

/** A plain PNG of the given size, made without any image library. */
function png(width: number, height: number) {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf: Buffer) => {
    let c = 0xffffffff;
    for (const byte of buf) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(8 + data.length + 4);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc(body), 8 + data.length);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bit depth
  header[9] = 2; // truecolour
  const rows = Buffer.alloc((width * 3 + 1) * height, 0xc8);
  for (let y = 0; y < height; y++) rows[y * (width * 3 + 1)] = 0; // filter byte
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', zlib.deflateSync(rows)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

async function upload(client: Client, path: string, form: FormData) {
  const response = await fetch(BASE + path, {
    method: 'POST',
    headers: {
      cookie: [...client.jar].map(([k, v]) => `${k}=${v}`).join('; '),
      'x-forwarded-for': client.ip,
    },
    body: form,
  });
  return { status: response.status, data: (await response.json().catch(() => null)) as any };
}

/**
 * The image and collection suites act as a second administrator: the admin write limit (60 a
 * minute) is per account, and the shared ADMIN has already spent much of it.
 */
let studioAdmin: Awaited<ReturnType<typeof createUser>>;
before(async () => {
  studioAdmin = await createUser('studio-admin');
  createdUserIds.push(studioAdmin.id);
  await sql`insert into user_roles (user_id, role_id) select ${studioAdmin.id}, id from roles where name = 'admin'`;
});

describe('studio images', () => {
  let piece: string;
  const images = { a: randomUUID(), b: randomUUID(), c: randomUUID() };
  const mainOf = async () => {
    const [row] = await sql`select imageurl from products where id = ${piece}`;
    const primary =
      await sql`select id from product_images where product_id = ${piece} and is_primary`;
    return { imageurl: row.imageurl as string, primary: primary.map((r) => r.id) };
  };

  before(async () => {
    piece = randomUUID();
    testProductIds.push(piece);
    await sql`insert into products (id, name, slug, imageurl, category_id)
              values (${piece}, ${`Sec Images ${RUN}`}, ${`sec-${RUN}-images`}, '/sample/placeholder.webp', ${CATEGORY})`;
    await sql`insert into product_variants (product_id, price, stock) values (${piece}, 10, 1)`;
    // Repository images: they let the gallery rules be checked without file storage.
    await sql`insert into product_images (id, product_id, image_url, is_primary, display_order) values
      (${images.a}, ${piece}, '/sample/mug-sand.webp', true, 1),
      (${images.b}, ${piece}, '/sample/bowl.webp', false, 2),
      (${images.c}, ${piece}, '/sample/candle-fig.webp', false, 3)`;
    await sql`update products set imageurl = '/sample/mug-sand.webp' where id = ${piece}`;
  });

  it('is closed to visitors and customers', async () => {
    const valid = png(300, 300);
    for (const client of [anon, B.client]) {
      const expected = client === anon ? 401 : 403;
      assert.equal(
        (
          await upload(
            client,
            `/api/admin/products/${piece}/images`,
            imageForm(valid, 'a.png', 'image/png')
          )
        ).status,
        expected
      );
      assert.equal(
        (await client.json('PATCH', `/api/admin/products/${piece}/images`, { order: [] })).status,
        expected
      );
      assert.equal(
        (await client.json('DELETE', `/api/admin/products/${piece}/images/${images.a}`)).status,
        expected
      );
      assert.equal((await client.json('POST', '/api/admin/images/sweep')).status, expected);
    }
  });

  it('rejects files that are not real images, whatever they are called', async () => {
    const path = `/api/admin/products/${piece}/images`;
    const cases: Array<[Buffer, string, string]> = [
      [Buffer.from('<?php system($_GET["c"]); ?>'), 'photo.jpg', 'image/jpeg'],
      [
        Buffer.from(
          '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><script>alert(1)</script></svg>'
        ),
        'logo.svg',
        'image/svg+xml',
      ],
      [Buffer.from('%PDF-1.7\n'), 'scan.png', 'image/png'],
      [png(100, 100), 'tiny.png', 'image/png'],
    ];
    for (const [bytes, name, type] of cases) {
      const response = await upload(studioAdmin.client, path, imageForm(bytes, name, type));
      assert.equal(response.status, 400, `${name}: ${JSON.stringify(response.data)}`);
      assert.ok(response.data.fields.file, name);
    }
    const tooBig = await upload(
      studioAdmin.client,
      path,
      imageForm(Buffer.alloc(5 * 1024 * 1024, 1), 'big.jpg', 'image/jpeg')
    );
    assert.equal(tooBig.status, 413);
    const none = await studioAdmin.client.json('POST', path, {});
    assert.equal(none.status, 400);
    assert.equal(
      (await sql`select count(*)::int as n from product_images where product_id = ${piece}`)[0].n,
      3,
      'nothing added'
    );
  });

  it(
    'without storage configured, a valid image is refused rather than half-saved',
    { skip: STORAGE && 'storage is configured' },
    async () => {
      const response = await upload(
        studioAdmin.client,
        `/api/admin/products/${piece}/images`,
        imageForm(png(300, 300), 'ok.png', 'image/png')
      );
      assert.equal(response.status, 503);
      assert.equal(response.data.code, 'STORAGE_UNAVAILABLE');
    }
  );

  it('reorders and sets the main image, keeping the shop’s cover in step', async () => {
    const arrange = (body: unknown) =>
      studioAdmin.client.json('PATCH', `/api/admin/products/${piece}/images`, body);
    assert.equal(
      (await arrange({ order: [images.a, images.b] })).status,
      400,
      'must list every image'
    );
    assert.equal((await arrange({ order: [images.a, images.b, images.c, images.c] })).status, 400);
    assert.equal((await arrange({ order: [images.a, images.b, randomUUID()] })).status, 400);
    assert.equal((await arrange({ order: [images.a, images.b, images.c], extra: 1 })).status, 400);

    assert.equal(
      (await arrange({ order: [images.c, images.a, images.b], primary: images.b })).status,
      200
    );
    const rows =
      await sql`select id from product_images where product_id = ${piece} order by display_order`;
    assert.deepEqual(
      rows.map((r) => r.id),
      [images.c, images.a, images.b]
    );
    assert.deepEqual(await mainOf(), { imageurl: '/sample/bowl.webp', primary: [images.b] });
  });

  it('removing the main image promotes the next; removing all restores the placeholder', async () => {
    const remove = (id: string) =>
      studioAdmin.client.json('DELETE', `/api/admin/products/${piece}/images/${id}`);
    assert.equal((await remove(images.b)).status, 200);
    assert.deepEqual(await mainOf(), { imageurl: '/sample/candle-fig.webp', primary: [images.c] });
    assert.equal((await remove(randomUUID())).status, 404);
    await remove(images.c);
    await remove(images.a);
    assert.deepEqual(await mainOf(), { imageurl: '/sample/placeholder.webp', primary: [] });
    // Repository images are never deleted by the studio.
    assert.equal((await fetch(`${BASE}/sample/bowl.webp`)).status, 200);
    const events =
      await sql`select action from admin_events where entity_id = ${piece} order by created_at`;
    assert.deepEqual(
      events.map((e) => e.action),
      ['image.arrange', 'image.remove', 'image.remove', 'image.remove']
    );
  });

  it(
    'uploads, replaces and deletes stored files, never one still in use',
    { skip: NO_STORAGE },
    async () => {
      const path = `/api/admin/products/${piece}/images`;
      const added = await upload(
        studioAdmin.client,
        path,
        imageForm(png(640, 480), 'one.png', 'image/png')
      );
      assert.equal(added.status, 201, JSON.stringify(added.data));
      const first = added.data.image;
      assert.match(first.url, /^\/media\/development\/products\//);
      assert.equal((await fetch(media(first.url))).headers.get('content-type'), 'image/webp');
      assert.deepEqual((await mainOf()).imageurl, first.url, 'first image becomes the cover');

      // Another piece refers to the same file: removing it here must not delete it.
      const other = randomUUID();
      testProductIds.push(other);
      await sql`insert into products (id, name, slug, imageurl) values (${other}, 'Sec shared', ${`sec-${RUN}-shared`}, ${first.url})`;
      const replaced = await upload(
        studioAdmin.client,
        path,
        imageForm(png(500, 500), 'two.png', 'image/png', { replace: first.id })
      );
      assert.equal(replaced.status, 200);
      assert.notEqual(replaced.data.image.url, first.url);
      await new Promise((resolve) => setTimeout(resolve, 1500)); // cleanup runs after the response
      assert.equal((await fetch(media(first.url))).status, 200, 'a file still in use is kept');

      await studioAdmin.client.json('DELETE', `${path}/${first.id}`);
      await new Promise((resolve) => setTimeout(resolve, 1500));
      assert.equal(
        (await fetch(media(replaced.data.image.url), { cache: 'no-store' })).status,
        404,
        'an unused file is deleted'
      );
    }
  );
});

describe('studio collections', () => {
  const created: string[] = [];
  const createCollection = async (body: Record<string, unknown>) => {
    const response = await studioAdmin.client.json('POST', '/api/admin/categories', body);
    if (response.status === 201) {
      created.push(response.data!.category.id);
      testCategoryIds.push(response.data!.category.id);
    }
    return response;
  };

  it('is closed to visitors and customers', async () => {
    for (const client of [anon, B.client]) {
      const expected = client === anon ? 401 : 403;
      assert.equal(
        (await client.json('POST', '/api/admin/categories', { name: 'x' })).status,
        expected
      );
      assert.equal(
        (await client.json('PUT', '/api/admin/categories', { order: [] })).status,
        expected
      );
      assert.equal(
        (await client.json('PATCH', `/api/admin/categories/${CATEGORY}`, { name: 'x' })).status,
        expected
      );
      assert.equal(
        (await client.json('DELETE', `/api/admin/categories/${CATEGORY}`)).status,
        expected
      );
      assert.equal((await client.page('/admin/categories')).status, client === anon ? 307 : 404);
    }
  });

  it('creates collections with unique URLs, at the end of the shop order', async () => {
    const first = await createCollection({ name: `Sec Rings ${RUN}`, description: 'Bands' });
    assert.equal(first.status, 201);
    assert.equal(first.data!.category.slug, `sec-rings-${RUN}`);
    const again = await createCollection({ name: `Sec Rings ${RUN}` });
    assert.equal(again.data!.category.slug, `sec-rings-${RUN}-2`);
    const taken = await createCollection({ name: 'Other', slug: `sec-rings-${RUN}` });
    assert.equal(taken.status, 409);
    assert.equal((await createCollection({ name: '', sort_order: 1 })).status, 400);
    const [last] = await sql`select id from categories order by sort_order desc, name desc limit 1`;
    assert.equal(last.id, created[1]);
  });

  it('reorders the shop’s collections and requires every collection once', async () => {
    const original = (await sql`select id from categories order by sort_order, name`).map(
      (r) => r.id as string
    );
    const reversed = [...original].reverse();
    assert.equal(
      (await studioAdmin.client.json('PUT', '/api/admin/categories', { order: reversed.slice(1) }))
        .status,
      400
    );
    assert.equal(
      (await studioAdmin.client.json('PUT', '/api/admin/categories', { order: reversed })).status,
      200
    );
    const shop = (await anon.json('GET', '/api/catalogue')).data!.categories.map(
      (c: { id: string }) => c.id
    );
    // The shop lists only collections with something on sale, in the studio's order.
    const onSale = new Set(
      (
        await sql`select distinct category_id from products where status = 'active' and category_id is not null`
      ).map((r) => r.category_id as string)
    );
    assert.deepEqual(
      shop,
      reversed.filter((id) => onSale.has(id)),
      'the shop uses the studio order and skips empty collections'
    );
    await studioAdmin.client.json('PUT', '/api/admin/categories', { order: original });
  });

  it('locks a collection’s URL while it has pieces on sale', async () => {
    const id = created[0];
    const piece = randomUUID();
    testProductIds.push(piece);
    await sql`insert into products (id, name, slug, status, imageurl, category_id)
              values (${piece}, 'Sec ring', ${`sec-${RUN}-ring`}, 'active', '/sample/placeholder.webp', ${id})`;
    const moved = await studioAdmin.client.json('PATCH', `/api/admin/categories/${id}`, {
      name: `Sec Rings ${RUN}`,
      slug: `sec-moved-${RUN}`,
    });
    assert.equal(moved.status, 409);
    assert.ok(moved.data!.fields.slug);
    const renamed = await studioAdmin.client.json('PATCH', `/api/admin/categories/${id}`, {
      name: `Sec Bands ${RUN}`,
    });
    assert.equal(renamed.status, 200);
  });

  it('refuses to delete a collection with pieces unless they are moved in the same step', async () => {
    const [full, empty] = created;
    const refused = await studioAdmin.client.json('DELETE', `/api/admin/categories/${full}`);
    assert.equal(refused.status, 409);
    assert.equal(refused.data!.code, 'HAS_PRODUCTS');
    assert.equal(
      (await studioAdmin.client.json('DELETE', `/api/admin/categories/${full}?move_to=${full}`))
        .status,
      400
    );

    const deleted = await studioAdmin.client.json(
      'DELETE',
      `/api/admin/categories/${full}?move_to=${empty}`
    );
    assert.equal(deleted.status, 200);
    assert.equal((await sql`select 1 from categories where id = ${full}`).length, 0);
    const [piece] = await sql`select category_id from products where slug = ${`sec-${RUN}-ring`}`;
    assert.equal(piece.category_id, empty, 'pieces moved, none left without a collection');
    const [event] =
      await sql`select changes from admin_events where entity_id = ${full} and action = 'category.delete'`;
    assert.equal(event.changes.moved_products_to, empty);
  });

  it('collection images use the same checks as product images', async () => {
    const path = `/api/admin/categories/${created[1]}/image`;
    const bad = await upload(
      studioAdmin.client,
      path,
      imageForm(Buffer.from('not an image'), 'x.jpg', 'image/jpeg')
    );
    assert.equal(bad.status, 400);
    if (!STORAGE) {
      const good = await upload(
        studioAdmin.client,
        path,
        imageForm(png(300, 300), 'c.png', 'image/png')
      );
      assert.equal(good.status, 503);
    }
  });
});

// --- Studio: store settings and discount codes

describe('store settings', () => {
  let original: Record<string, any> | null;
  before(async () => {
    const [row] = await sql`select settings from store_settings where id = 1`;
    original = row?.settings ?? null;
  });
  after(async () => {
    // Put the shop back as it was, through the API so the settings cache is cleared too.
    const { DEFAULT_SETTINGS, withDefaults } = await import('../../app/lib/settings');
    const restore = original ? withDefaults(original) : DEFAULT_SETTINGS;
    await studioAdmin.client.json('PUT', '/api/admin/settings', restore);
    if (!original) await sql`delete from store_settings where id = 1`;
  });

  /** The settings the studio would send: the document the editor page was given. */
  async function current() {
    const [row] = await sql`select settings from store_settings where id = 1`;
    const { DEFAULT_SETTINGS, withDefaults } = await import('../../app/lib/settings');
    return row ? withDefaults(row.settings) : DEFAULT_SETTINGS;
  }

  it('is closed to visitors and customers', async () => {
    const body = await current();
    assert.equal((await anon.json('PUT', '/api/admin/settings', body)).status, 401);
    assert.equal((await B.client.json('PUT', '/api/admin/settings', body)).status, 403);
    assert.equal((await B.client.page('/admin/settings')).status, 404);
  });

  it('refuses unknown fields and invalid values, naming each field', async () => {
    const body = { ...(await current()), isAdmin: true, contactEmail: 'nope' };
    const response = await studioAdmin.client.json('PUT', '/api/admin/settings', body);
    assert.equal(response.status, 400);
    assert.match(response.data!.fields._, /isAdmin/);
    assert.ok(response.data!.fields.contactEmail);
  });

  it('saves, shows the new name on the shop at once, and escapes it', async () => {
    const name = `Sec <b>Shop</b> ${RUN}`;
    const body = { ...(await current()), name };
    const response = await studioAdmin.client.json('PUT', '/api/admin/settings', body);
    assert.equal(response.status, 200, JSON.stringify(response.data));
    const html = await (await fetch(`${BASE}/about`, { cache: 'no-store' })).text();
    assert.ok(html.includes(`Sec &lt;b&gt;Shop&lt;/b&gt; ${RUN}`), 'new name rendered, escaped');
    assert.ok(!html.includes(`<b>Shop</b> ${RUN}`), 'never as markup');
    const [event] =
      await sql`select changes from admin_events where action = 'settings.update' and actor_id = ${studioAdmin.id} order by created_at desc limit 1`;
    assert.deepEqual(event.changes.sections, ['name']);
  });

  it('accepts only uploaded store images and safe links in the settings', async () => {
    const base = await current();
    const response = await studioAdmin.client.json('PUT', '/api/admin/settings', {
      ...base,
      brand: { ...base.brand, logo: 'https://evil.example/logo.png' },
      hero: { ...base.hero, primaryHref: 'javascript:alert(1)' },
      social: { ...base.social, instagram: '//evil.example' },
    });
    assert.equal(response.status, 400);
    for (const field of ['brand.logo', 'hero.primaryHref', 'social.instagram']) {
      assert.ok(response.data!.fields[field], field);
    }
  });

  it('stores settings images for administrators only, and only real images', async () => {
    const form = () => imageForm(png(400, 120), 'logo.png', 'image/png');
    assert.equal((await upload(anon, '/api/admin/media', form())).status, 401);
    assert.equal((await upload(B.client, '/api/admin/media', form())).status, 403);
    const text = imageForm(Buffer.from('<script>alert(1)</script>'), 'logo.png', 'image/png');
    assert.equal((await upload(studioAdmin.client, '/api/admin/media', text)).status, 400);
    const stored = await upload(studioAdmin.client, '/api/admin/media', form());
    if (stored.status === 503) return; // no image storage configured for this run
    assert.equal(stored.status, 201);
    assert.match(
      stored.data.image.url,
      /^\/media\/[a-z]+\/store\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.webp$/
    );
    const file = await fetch(media(stored.data.image.url));
    assert.equal(file.status, 200);
    assert.equal(file.headers.get('content-type'), 'image/webp');
  });

  it('previews a draft only in the browser of the administrator who opened it', async () => {
    const base = await current();
    const draftName = `Draft Shop ${RUN}`;
    const draft = { ...base, name: draftName };
    assert.equal((await anon.json('PUT', '/api/admin/settings/draft', draft)).status, 401);
    assert.equal((await B.client.json('PUT', '/api/admin/settings/draft', draft)).status, 403);
    const stored = await studioAdmin.client.json('PUT', '/api/admin/settings/draft', draft);
    assert.equal(stored.status, 200, JSON.stringify(stored.data));
    const [row] =
      await sql`select settings->>'name' as name, draft->>'name' as draft from store_settings where id = 1`;
    assert.equal(row.draft, draftName);
    assert.notEqual(row.name, draftName, 'the published settings are untouched');

    // A customer cannot switch preview on: no draft-mode cookie, and the shop stays published.
    const customer = B.client.clone();
    const refused = await customer.page('/api/admin/preview?path=/about');
    assert.equal(refused.status, 403);
    assert.ok(!customer.jar.has('__prerender_bypass'));
    const visitorHtml = await (await fetch(`${BASE}/about`, { cache: 'no-store' })).text();
    assert.ok(!visitorHtml.includes(draftName), 'visitors never see the draft');

    // The administrator's browser does, with a banner, until it leaves preview.
    const admin = studioAdmin.client.clone();
    const opened = await admin.page('/api/admin/preview?path=/about');
    assert.equal(opened.status, 303);
    assert.equal(opened.headers.get('location'), '/about');
    assert.ok(admin.jar.has('__prerender_bypass'), 'draft mode switched on');
    const previewHtml = await (await admin.page('/about')).text();
    assert.ok(previewHtml.includes(draftName), 'the draft is shown');
    assert.ok(previewHtml.includes('Leave preview'));

    // Only paths on this site are opened.
    for (const path of ['//evil.example', 'https://evil.example', '/\\evil.example']) {
      const response = await admin.page(`/api/admin/preview?path=${encodeURIComponent(path)}`);
      assert.equal(response.headers.get('location'), '/', path);
    }

    const left = await admin.page('/api/admin/preview?exit=1');
    assert.equal(left.status, 303);
    assert.ok(!admin.jar.has('__prerender_bypass'), 'draft mode switched off');
    const afterHtml = await (await admin.page('/about')).text();
    assert.ok(!afterHtml.includes(draftName));

    // Saving publishes and clears the draft.
    await studioAdmin.client.json('PUT', '/api/admin/settings', base);
    const [cleared] = await sql`select draft from store_settings where id = 1`;
    assert.equal(cleared.draft, null);
  });
});

describe('discount codes', () => {
  let discountAdmin: Awaited<ReturnType<typeof createUser>>;
  let buyer: Awaited<ReturnType<typeof createUser>>;
  const CODE = `SEC${RUN}`.toUpperCase();
  const created: string[] = [];

  const rule = (overrides: Record<string, unknown> = {}) => ({
    code: CODE,
    kind: 'percent',
    value: 10,
    minSubtotalCents: 0,
    startsAt: null,
    endsAt: null,
    maxRedemptions: null,
    isActive: true,
    ...overrides,
  });

  before(async () => {
    discountAdmin = await createUser('discount-admin');
    buyer = await createUser('discount-buyer');
    createdUserIds.push(discountAdmin.id, buyer.id);
    await sql`insert into user_roles (user_id, role_id) select ${discountAdmin.id}, id from roles where name = 'admin'`;
  });
  after(async () => {
    if (created.length) await sql`delete from discounts where id = any(${created})`;
  });

  const create = async (body: Record<string, unknown>) => {
    const response = await discountAdmin.client.json('POST', '/api/admin/discounts', body);
    if (response.status === 201) created.push(response.data!.discount.id);
    return response;
  };
  const quote = (code: string, quantity = 5) =>
    buyer.client.json('POST', '/api/checkout/quote', {
      items: [{ variant_id: v(CHEAP.id), quantity }],
      discount_code: code,
    });

  it('is closed to visitors and customers', async () => {
    assert.equal((await anon.json('POST', '/api/admin/discounts', rule())).status, 401);
    assert.equal((await B.client.json('POST', '/api/admin/discounts', rule())).status, 403);
    assert.equal(
      (await B.client.json('PATCH', `/api/admin/discounts/${randomUUID()}`, rule())).status,
      403
    );
    assert.equal((await B.client.page('/admin/discounts')).status, 404);
    assert.equal((await anon.json('POST', '/api/checkout/quote', {})).status, 401);
  });

  it('creates codes with validated rules, unique codes, and an activity record', async () => {
    const response = await create(rule({ code: CODE.toLowerCase() }));
    assert.equal(response.status, 201, JSON.stringify(response.data));
    const [row] = await sql`select code from discounts where id = ${response.data!.discount.id}`;
    assert.equal(row.code, CODE, 'stored upper-case');
    const duplicate = await create(rule());
    assert.equal(duplicate.status, 409);
    assert.ok(duplicate.data!.fields.code);
    const bad = await create(rule({ code: 'x', value: 500, redemptions: 99 }));
    assert.equal(bad.status, 400);
    assert.ok(bad.data!.fields.code && bad.data!.fields.value && bad.data!.fields._);
    const [event] =
      await sql`select action from admin_events where entity_id = ${response.data!.discount.id}`;
    assert.equal(event.action, 'discount.create');
  });

  it('prices a code on the server: discount first, then shipping on the discounted subtotal', async () => {
    // 5 × $20 = $100; 10% off = $10; $90 is under the free-shipping threshold: + $8.
    const response = await quote(CODE.toLowerCase());
    assert.equal(response.status, 200, JSON.stringify(response.data));
    assert.deepEqual(response.data, {
      subtotal: '100.00',
      shipping: '8.00',
      discount: { code: CODE, amount: '10.00' },
      amount: '98.00',
    });
  });

  it('answers every unusable code the same way', async () => {
    const off = await create(rule({ code: `${CODE}OFF`, isActive: false }));
    const ended = await create(
      rule({
        code: `${CODE}END`,
        startsAt: '2020-01-01T00:00:00.000Z',
        endsAt: '2020-02-01T00:00:00.000Z',
      })
    );
    assert.equal(off.status, 201);
    assert.equal(ended.status, 201);
    const answers = await Promise.all(
      [`${CODE}OFF`, `${CODE}END`, `NOPE${RUN}`, '<script>'].map((code) => quote(code))
    );
    for (const answer of answers) assert.equal(answer.status, 400);
    assert.equal(new Set(answers.map((answer) => answer.data!.error)).size, 1);
  });

  it('records the discount on the order, counts the redemption, and stops at the limit', async () => {
    const limited = await create(rule({ code: `${CODE}ONE`, maxRedemptions: 1 }));
    const intent = await buyer.client.json('POST', '/api/create-payment-intent', {
      shipping_address: SHIPPING,
      items: [{ variant_id: v(CHEAP.id), quantity: 5 }],
      discount_code: `${CODE}ONE`,
      discount_cents: 9999, // ignored: amounts never come from the browser
    });
    assert.equal(intent.status, 200, JSON.stringify(intent.data));
    assert.equal(intent.data!.amount, '98.00');
    const id = piId(intent.data!.clientSecret);
    await pay(id);
    const order = await buyer.client.json('POST', '/api/orders', {
      payment_intent_id: id,
      shipping_address: SHIPPING,
    });
    assert.equal(order.status, 201, JSON.stringify(order.data));
    const [row] =
      await sql`select discount_code, discount_total, total from orders where stripe_payment_intent_id = ${id}`;
    assert.equal(row.discount_code, `${CODE}ONE`);
    assert.equal(Number(row.discount_total), 10);
    assert.equal(Number(row.total), 98);
    const [counted] =
      await sql`select redemptions from discounts where id = ${limited.data!.discount.id}`;
    assert.equal(counted.redemptions, 1);
    assert.equal((await quote(`${CODE}ONE`)).status, 400, 'used up');
  });

  it('refuses an order whose PaymentIntent discount was altered after pricing', async () => {
    const intent = await buyer.client.json('POST', '/api/create-payment-intent', {
      shipping_address: SHIPPING,
      items: [{ variant_id: v(CHEAP.id), quantity: 5 }],
      discount_code: CODE,
    });
    const id = piId(intent.data!.clientSecret);
    // Someone with the secret key inflates the recorded discount; the paid amount no longer adds up.
    await stripe.paymentIntents.update(id, { metadata: { discount_cents: '5000' } });
    await pay(id);
    const order = await buyer.client.json('POST', '/api/orders', {
      payment_intent_id: id,
      shipping_address: SHIPPING,
    });
    assert.equal(order.status, 400);
    const rows =
      await sql`select count(*)::int as n from orders where stripe_payment_intent_id = ${id}`;
    assert.equal(rows[0].n, 0);
  });

  const startPayment = (user: { client: Client }, code: string) =>
    user.client.json('POST', '/api/create-payment-intent', {
      shipping_address: SHIPPING,
      items: [{ variant_id: v(CHEAP.id), quantity: 1 }],
      discount_code: code,
    });
  const reservation = async (paymentIntentId: string) =>
    (
      await sql`select status from discount_redemptions where payment_intent_id = ${paymentIntentId}`
    )[0]?.status as string | undefined;
  const shoppers = async (count: number, label: string) => {
    const users = await Promise.all(
      Array.from({ length: count }, (_, i) => createUser(`${label}-${i}`))
    );
    createdUserIds.push(...users.map((user) => user.id));
    return users;
  };

  it('holds the last uses of a limited code for one checkout each, even under a race', async () => {
    const code = `${CODE}RACE`;
    assert.equal((await create(rule({ code, maxRedemptions: 2 }))).status, 201);
    const racers = await shoppers(6, 'discount-racer');
    const answers = await Promise.all(racers.map((racer) => startPayment(racer, code)));
    const won = answers.filter((answer) => answer.status === 200);
    assert.equal(won.length, 2, JSON.stringify(answers.map((answer) => answer.status)));
    for (const lost of answers.filter((answer) => answer.status !== 200)) {
      assert.equal(lost.status, 400);
      assert.ok(lost.data!.fields.discount_code);
    }
    const [{ held, other }] = await sql`
      select count(*) filter (where r.status = 'reserved')::int as held,
             count(*) filter (where r.status <> 'reserved')::int as other
      from discount_redemptions r join discounts d on d.id = r.discount_id
      where d.code = ${code}`;
    assert.equal(held, 2);
    assert.equal(other, 0, 'a refused checkout leaves no reservation');
  });

  it('gives a held use back when the customer starts over, and when their order is cancelled', async () => {
    const code = `${CODE}HOLD`;
    const limited = await create(rule({ code, maxRedemptions: 1 }));
    assert.equal(limited.status, 201);
    const [first, second] = await shoppers(2, 'discount-holder');

    const opening = await startPayment(first, code);
    assert.equal(opening.status, 200, JSON.stringify(opening.data));
    const openingId = piId(opening.data!.clientSecret);
    assert.equal(await reservation(openingId), 'reserved');
    assert.equal((await startPayment(second, code)).status, 400, 'the only use is held');

    // Back to shipping and on to payment again: the earlier hold gives way to the new one.
    const again = await startPayment(first, code);
    assert.equal(again.status, 200, JSON.stringify(again.data));
    const againId = piId(again.data!.clientSecret);
    assert.equal(await reservation(openingId), 'released');
    assert.equal((await stripe.paymentIntents.retrieve(openingId)).status, 'canceled');

    await pay(againId);
    const order = await first.client.json('POST', '/api/orders', { payment_intent_id: againId });
    assert.equal(order.status, 201, JSON.stringify(order.data));
    assert.equal(await reservation(againId), 'redeemed');
    const counted = async () =>
      (await sql`select redemptions from discounts where id = ${limited.data!.discount.id}`)[0]
        .redemptions as number;
    assert.equal(await counted(), 1);
    assert.equal((await startPayment(second, code)).status, 400, 'used up');

    const cancelled = await setStatus(discountAdmin.client, order.data!.order.id, 'cancelled');
    assert.equal(cancelled.status, 200, JSON.stringify(cancelled.data));
    assert.equal(await reservation(againId), 'released');
    assert.equal(await counted(), 0, 'a cancelled order gives its use back');
    assert.equal((await startPayment(second, code)).status, 200);
  });

  it('releases a hold left open too long, cancelling its payment first', async () => {
    const code = `${CODE}LATE`;
    assert.equal((await create(rule({ code, maxRedemptions: 1 }))).status, 201);
    const [idle, next] = await shoppers(2, 'discount-idle');
    const stale = await startPayment(idle, code);
    assert.equal(stale.status, 200);
    const staleId = piId(stale.data!.clientSecret);
    await sql`update discount_redemptions set expires_at = now() - interval '1 minute' where payment_intent_id = ${staleId}`;

    const fresh = await startPayment(next, code);
    assert.equal(fresh.status, 200, JSON.stringify(fresh.data));
    assert.equal(await reservation(staleId), 'released');
    assert.equal((await stripe.paymentIntents.retrieve(staleId)).status, 'canceled');
    await assert.rejects(pay(staleId), 'a released hold cannot be paid');
  });

  it('keeps a hold whose payment already went through', async () => {
    const code = `${CODE}PAID`;
    assert.equal((await create(rule({ code, maxRedemptions: 1 }))).status, 201);
    const [payer, next] = await shoppers(2, 'discount-payer');
    const paying = await startPayment(payer, code);
    const payingId = piId(paying.data!.clientSecret);
    await pay(payingId); // paid, but the order has not been recorded yet
    await sql`update discount_redemptions set expires_at = now() - interval '1 minute' where payment_intent_id = ${payingId}`;
    assert.equal((await startPayment(next, code)).status, 400, 'the paid hold still counts');
    assert.equal(await reservation(payingId), 'reserved');
    const order = await payer.client.json('POST', '/api/orders', { payment_intent_id: payingId });
    assert.ok([200, 201].includes(order.status), JSON.stringify(order.data));
    assert.equal(await reservation(payingId), 'redeemed');
  });
});

// --- Cross-site requests and response headers

describe('cross-site requests and headers', () => {
  it('refuses API writes from another site, and accepts the store itself', async () => {
    const shopper = await createUser('origin-shopper');
    createdUserIds.push(shopper.id);
    const body = JSON.stringify({ variant_id: v(CHEAP.id), quantity: 1, mode: 'set' });
    const write = (origin: string) =>
      shopper.client.send('POST', '/api/cart', body, 'application/json', { origin });
    assert.equal((await write('https://evil.example')).status, 403);
    assert.equal((await write('null')).status, 403);
    const own = await write(new URL(BASE).origin);
    assert.equal(own.status, 200, await own.text());
    // The store's own account routes under /api/auth are covered too.
    const revoke = await shopper.client.send(
      'POST',
      '/api/auth/sessions/revoke-all',
      '{}',
      'application/json',
      {
        origin: 'https://evil.example',
      }
    );
    assert.equal(revoke.status, 403);
    assert.equal((await shopper.client.json('GET', '/api/me')).status, 200, 'still signed in');
    // Reads are unaffected.
    const read = await shopper.client.page('/api/cart', { origin: 'https://evil.example' });
    assert.equal(read.status, 200);
  });

  it('sends the security headers on pages, API answers and redirects', async () => {
    const responses = [
      await anon.page('/'),
      await anon.page('/api/catalogue'),
      await anon.page('/account'), // redirects to sign-in
    ];
    assert.ok([302, 303, 307].includes(responses[2].status));
    for (const response of responses) {
      assert.equal(response.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
      assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
      const csp = response.headers.get('content-security-policy') ?? '';
      assert.match(csp, /frame-ancestors 'self'/);
      assert.match(csp, /object-src 'none'/);
      assert.match(response.headers.get('permissions-policy') ?? '', /camera=\(\)/);
      assert.equal(response.headers.get('x-powered-by'), null);
      assert.equal(response.headers.get('x-xss-protection'), '0');
    }
  });
});

// --- Studio order detail, fulfilment and inventory

/**
 * These suites act as another administrator: the admin write limit (60 a minute) is per account,
 * and the earlier studio suites have already spent much of the other accounts' allowance.
 */
let fulfilAdmin: Awaited<ReturnType<typeof createUser>>;
before(async () => {
  fulfilAdmin = await createUser('fulfil-admin');
  createdUserIds.push(fulfilAdmin.id);
  await sql`insert into user_roles (user_id, role_id) select ${fulfilAdmin.id}, id from roles where name = 'admin'`;
});

describe('studio order fulfilment', () => {
  let buyer: Awaited<ReturnType<typeof createUser>>;
  const patch = (client: Client, id: string, body: unknown) =>
    client.json('PATCH', `/api/admin/orders/${id}`, body);
  const note = (client: Client, id: string, body: unknown) =>
    client.json('POST', `/api/admin/orders/${id}/notes`, body);
  const eventsFor = (orderId: string) =>
    sql`select action, changes, reason, actor_id from admin_events
        where entity_type = 'order' and entity_id = ${orderId} order by created_at`;
  const statusOf = async (orderId: string) =>
    (await sql`select status from orders where id = ${orderId}`)[0].status as string;
  const html = async (client: Client, path: string) => {
    const response = await client.page(path);
    return { status: response.status, text: await response.text() };
  };

  before(async () => {
    buyer = await createUser('fulfil-buyer');
    createdUserIds.push(buyer.id);
  });

  it('is closed to visitors and customers, including the order’s own buyer', async () => {
    const { orderId } = await placeOrder(buyer, 1);
    for (const client of [anon, B.client, buyer.client]) {
      const expected = client === anon ? 401 : 403;
      assert.equal((await patch(client, orderId, { status: 'shipped' })).status, expected);
      assert.equal((await note(client, orderId, { note: 'x' })).status, expected);
      for (const path of [
        `/admin/orders/${orderId}`,
        '/admin/orders',
        '/admin/inventory',
        '/admin/messages',
      ]) {
        const page = await client.page(path);
        assert.equal(page.status, client === anon ? 307 : 404, path);
      }
    }
    assert.equal(await statusOf(orderId), 'processing');
    assert.equal((await eventsFor(orderId)).length, 0);
  });

  it('shows an order to administrators; unknown and malformed ids are not found', async () => {
    const { orderId } = await placeOrder(buyer, 1);
    const page = await html(fulfilAdmin.client, `/admin/orders/${orderId}`);
    assert.equal(page.status, 200);
    assert.ok(page.text.includes(`Order ${orderId.slice(0, 8).toUpperCase()}`));
    assert.ok(page.text.includes(`Security Test Piece (cheap) ${RUN}`), 'the items as bought');

    assert.equal((await fulfilAdmin.client.page(`/admin/orders/${randomUUID()}`)).status, 404);
    assert.equal((await fulfilAdmin.client.page('/admin/orders/nope')).status, 404);
    assert.equal((await note(fulfilAdmin.client, randomUUID(), { note: 'x' })).status, 404);
    assert.equal((await note(fulfilAdmin.client, 'nope', { note: 'x' })).status, 404);
    assert.equal(
      (await patch(fulfilAdmin.client, randomUUID(), { status: 'shipped' })).status,
      404
    );
  });

  it('finds orders by number, email or name, and pages through them', async () => {
    const { orderId } = await placeOrder(buyer, 1);
    const ref = orderId.slice(0, 8).toUpperCase();
    for (const q of [ref, `#${ref.toLowerCase()}`, buyer.email]) {
      const page = await html(
        fulfilAdmin.client,
        `/admin/orders?status=all&q=${encodeURIComponent(q)}`
      );
      assert.equal(page.status, 200, q);
      assert.ok(page.text.includes(ref), q);
      assert.ok(page.text.includes(orderId), `${q} links the order`);
    }
    const none = await html(
      fulfilAdmin.client,
      `/admin/orders?status=all&q=${encodeURIComponent('%')}`
    );
    // The full id, not the short reference: eight hex digits can turn up elsewhere in a page.
    assert.ok(!none.text.includes(orderId), 'search text is literal');
    assert.equal((await fulfilAdmin.client.page('/admin/orders?status=bogus&page=-3')).status, 200);
  });

  it('ships with tracking, emails it to the customer and records who did it', async () => {
    const since = Date.now();
    const { orderId } = await placeOrder(buyer, 1);
    const tracking = `JD${randomInt(10 ** 9, 10 ** 10)}`;
    const shipped = await patch(fulfilAdmin.client, orderId, {
      status: 'shipped',
      carrier: 'DHL',
      tracking_number: tracking,
    });
    assert.equal(shipped.status, 200, JSON.stringify(shipped.data));
    assert.equal(await statusOf(orderId), 'shipped');

    const [event] = await eventsFor(orderId);
    assert.equal(event.action, 'order.ship');
    assert.equal(event.actor_id, fulfilAdmin.id);
    assert.deepEqual(event.changes, {
      status: ['processing', 'shipped'],
      carrier: 'DHL',
      tracking_number: tracking,
      notified: true,
    });

    const emails = await emailsTo(buyer.email, `Tracking: DHL ${tracking}`, { since });
    assert.equal(emails.length, 1);
    assert.equal(emails[0].subject, `Order ${orderId.slice(0, 8).toUpperCase()} is on its way`);
    assert.ok((await html(fulfilAdmin.client, `/admin/orders/${orderId}`)).text.includes(tracking));

    assert.equal((await patch(fulfilAdmin.client, orderId, { status: 'delivered' })).status, 200);
    assert.deepEqual(
      (await eventsFor(orderId)).map((row) => row.action),
      ['order.ship', 'order.deliver']
    );
  });

  it('can ship without emailing the customer', async () => {
    const since = Date.now();
    const { orderId } = await placeOrder(buyer, 1);
    assert.equal(
      (await patch(fulfilAdmin.client, orderId, { status: 'shipped', notify: false })).status,
      200
    );
    await new Promise((resolve) => setTimeout(resolve, 1500)); // emails go out after the response
    const ref = orderId.slice(0, 8).toUpperCase();
    const all = await emailsTo(buyer.email, orderId, { since }); // the confirmation, at least
    assert.ok(all.length >= 1);
    assert.ok(!all.some((email) => email.subject === `Order ${ref} is on its way`));
    const [event] = await eventsFor(orderId);
    assert.equal(event.changes.notified, false);
  });

  it('refuses invalid changes field by field and changes nothing', async () => {
    const stock = await stockOf(CHEAP.id);
    const { orderId } = await placeOrder(buyer, 1);
    const cases: [unknown, string][] = [
      [{ status: 'shipped', tracking_number: '<script>' }, 'tracking_number'],
      [{ status: 'shipped', carrier: 'DHL' }, 'tracking_number'],
      [{ status: 'cancelled', tracking_number: 'AB123456' }, 'tracking_number'],
      [{ status: 'shipped', paid: false }, '_'],
      [{ status: 'shipped', notify: 'yes' }, 'notify'],
      [{ status: 'cancelled', reason: 'x'.repeat(201) }, 'reason'],
      [{ status: 'completed' }, 'status'],
    ];
    for (const [body, field] of cases) {
      const response = await patch(fulfilAdmin.client, orderId, body);
      assert.equal(response.status, 400, JSON.stringify(body));
      assert.ok(response.data!.fields?.[field], `${JSON.stringify(body)} → ${field}`);
    }
    assert.equal((await patch(fulfilAdmin.client, orderId, ['shipped'])).status, 400);
    assert.equal(await statusOf(orderId), 'processing');
    assert.equal((await eventsFor(orderId)).length, 0);
    assert.equal(await stockOf(CHEAP.id), stock - 1, 'only the purchase took stock');
  });

  it('cancels with a reason: restocks and refunds once, records both; a retry adds nothing', async () => {
    const stock = await stockOf(CHEAP.id);
    const { orderId, paymentIntentId } = await placeOrder(buyer, 2);
    const reason = 'Customer asked to cancel';
    assert.equal(
      (await patch(fulfilAdmin.client, orderId, { status: 'cancelled', reason })).status,
      200
    );
    assert.equal((await patch(fulfilAdmin.client, orderId, { status: 'cancelled' })).status, 200);
    assert.equal(await stockOf(CHEAP.id), stock, 'restocked exactly once');

    const refunds = await stripe.refunds.list({ payment_intent: paymentIntentId });
    assert.equal(refunds.data.length, 1);
    const events = await eventsFor(orderId);
    assert.deepEqual(
      events.map((row) => row.action),
      ['order.cancel', 'order.refund']
    );
    assert.equal(events[0].reason, reason);
    assert.deepEqual(events[0].changes, { status: ['processing', 'cancelled'] });
    assert.equal(events[1].changes.refund_id, refunds.data[0].id);
    assert.equal(events[1].changes.amount, (2 * CHEAP.cents + 800) / 100);
    assert.ok(events.every((row) => row.actor_id === fulfilAdmin.id));
  });

  it('moves an order once when the same change is sent concurrently', async () => {
    const { orderId } = await placeOrder(buyer, 1);
    const results = await Promise.all(
      [1, 2, 3].map(() => patch(fulfilAdmin.client, orderId, { status: 'shipped' }))
    );
    assert.deepEqual(results.map((result) => result.status).sort(), [200, 409, 409]);
    assert.equal((await eventsFor(orderId)).length, 1);
  });

  it('keeps internal notes in the history, validated and hidden from the customer', async () => {
    const { orderId } = await placeOrder(buyer, 1);
    const empty = await note(fulfilAdmin.client, orderId, { note: '   ' });
    assert.equal(empty.status, 400);
    assert.ok(empty.data!.fields.note);
    const extra = await note(fulfilAdmin.client, orderId, { note: 'ok', public: true });
    assert.equal(extra.status, 400);
    assert.ok(extra.data!.fields._);
    assert.equal((await note(fulfilAdmin.client, orderId, { note: 'x'.repeat(1001) })).status, 400);

    const text = `Gift wrap ${RUN} <b>fragile</b>`;
    assert.equal((await note(fulfilAdmin.client, orderId, { note: text })).status, 201);
    const [event] = await eventsFor(orderId);
    assert.equal(event.action, 'order.note');
    assert.equal(event.changes.note, text);

    const page = await html(fulfilAdmin.client, `/admin/orders/${orderId}`);
    assert.ok(page.text.includes(`Gift wrap ${RUN}`));
    assert.ok(!page.text.includes('<b>fragile</b>'), 'notes are shown as text');
    const own = await buyer.client.json('GET', `/api/orders/${orderId}`);
    assert.equal(own.status, 200);
    assert.ok(!JSON.stringify(own.data).includes(`Gift wrap ${RUN}`));
    assert.equal(await statusOf(orderId), 'processing', 'a note changes nothing else');
  });
});

describe('studio inventory', () => {
  let product: string;
  // INV-: the products suite already uses SEC-<run>-…, and SKUs are unique.
  const sku = (size: number) => `INV-${RUN}-${size}`.toUpperCase();
  const variants: Record<number, string> = {};
  const page = async (query: string) => {
    const response = await fulfilAdmin.client.page(`/admin/inventory${query}`);
    assert.equal(response.status, 200, query);
    return response.text();
  };

  before(async () => {
    product = randomUUID();
    testProductIds.push(product);
    await sql`insert into products (id, name, slug, imageurl, category_id, status, option1_name)
              values (${product}, ${`Sec Inventory ${RUN}`}, ${`sec-${RUN}-inventory`},
                      '', ${CATEGORY}, 'active', 'Size')`;
    // 40 sold out, 45 low, 50 plenty, 55 retired.
    for (const [size, stock, active] of [
      [40, 0, true],
      [45, 3, true],
      [50, 30, true],
      [55, 9, false],
    ] as const) {
      const [row] = await sql`
        insert into product_variants (product_id, option1_value, sku, price, stock, is_active, position)
        values (${product}, ${String(size)}, ${sku(size)}, 25, ${stock}, ${active}, ${size})
        returning id`;
      variants[size] = row.id;
    }
  });

  it('lists the variants customers can buy, filtered by stock and searched by SKU', async () => {
    const q = `?q=${encodeURIComponent(`INV-${RUN}`)}`;
    const onSale = await page(q);
    for (const size of [40, 45, 50]) assert.ok(onSale.includes(sku(size)), `${size}`);
    assert.ok(!onSale.includes(sku(55)), 'retired variants are hidden by default');
    assert.ok((await page(`${q}&show=all`)).includes(sku(55)));

    const out = await page(`${q}&stock=out`);
    assert.ok(out.includes(sku(40)) && !out.includes(sku(45)) && !out.includes(sku(50)));
    const low = await page(`${q}&stock=low`);
    assert.ok(low.includes(sku(45)) && !low.includes(sku(40)) && !low.includes(sku(50)));
    const plenty = await page(`${q}&stock=in`);
    assert.ok(plenty.includes(sku(50)) && !plenty.includes(sku(45)));
    // The product's name matches too; a draft product leaves the on-sale view.
    assert.ok((await page(`?q=${encodeURIComponent(`Sec Inventory ${RUN}`)}`)).includes(sku(45)));
    await sql`update products set status = 'draft' where id = ${product}`;
    assert.ok(!(await page(q)).includes(sku(45)));
    assert.ok((await page(`${q}&show=all`)).includes(sku(45)));
    await sql`update products set status = 'active' where id = ${product}`;
  });

  it('treats search text literally and ignores nonsense parameters', async () => {
    assert.ok(!(await page(`?q=${encodeURIComponent('%')}&show=all`)).includes(sku(40)));
    await page(`?q=${encodeURIComponent("'; drop table products; --")}`);
    await page('?sort=bogus&dir=sideways&page=-4&show=x&stock=lots');
    await page('?page=99999');
  });

  it('stock changed from the inventory is logged and listed as a recent change', async () => {
    const reason = `Sec restock ${RUN}`;
    const response = await fulfilAdmin.client.json(
      'POST',
      `/api/admin/variants/${variants[45]}/stock`,
      { operation: 'add', quantity: 2, reason }
    );
    assert.equal(response.status, 200);
    assert.equal(response.data!.stock, 5);
    const text = await page('');
    assert.ok(text.includes(reason));
    const [event] = await sql`
      select action, actor_id, changes from admin_events
      where entity_type = 'variant' and entity_id = ${variants[45]}`;
    assert.equal(event.action, 'inventory.add');
    assert.equal(event.actor_id, fulfilAdmin.id);
    assert.deepEqual(event.changes.stock, [3, 5]);
  });
});

// --- Studio catalogue tools: CSV, customers, media, order emails

describe('studio catalogue tools', () => {
  let tools: Awaited<ReturnType<typeof createUser>>;
  let collectionSlug: string;
  let piece: { id: string; slug: string; variant: string };
  const newHandle = `sec-${RUN}-csv-lamp`;
  const importCsv = (client: Client, csv: string, apply = false, type = 'text/csv') =>
    client.send('POST', `/api/admin/products/import${apply ? '?apply=1' : ''}`, csv, type);

  before(async () => {
    tools = await createUser('tools-admin');
    createdUserIds.push(tools.id);
    await sql`insert into user_roles (user_id, role_id) select ${tools.id}, id from roles where name = 'admin'`;
    [{ slug: collectionSlug }] = await sql`select slug from categories where id = ${CATEGORY}`;
    const created = await tools.client.json('POST', '/api/admin/products', {
      name: `=HYPERLINK("https://evil.example") ${RUN}`,
      status: 'active',
      category_id: CATEGORY,
      variants: [{ price: '12.00', stock: 3, sku: `SEC-${RUN}-CSV` }],
    });
    assert.equal(created.status, 201, JSON.stringify(created.data));
    const [row] =
      await sql`select p.id, p.slug, v.id as variant from products p join product_variants v on v.product_id = p.id where p.id = ${created.data!.product.id}`;
    piece = row as typeof piece;
    testProductIds.push(piece.id);
  });
  after(async () => {
    const [created] = await sql`select id from products where slug = ${newHandle}`;
    if (created) testProductIds.push(created.id);
  });

  it('exports products to administrators only, with formulas neutralised', async () => {
    assert.equal((await anon.json('GET', '/api/admin/products/export')).status, 401);
    assert.equal((await B.client.json('GET', '/api/admin/products/export')).status, 403);
    const response = await tools.client.page('/api/admin/products/export');
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type') ?? '', /^text\/csv/);
    assert.match(response.headers.get('content-disposition') ?? '', /^attachment; filename=/);
    const bytes = new Uint8Array(await response.arrayBuffer());
    assert.deepEqual([...bytes.slice(0, 3)], [0xef, 0xbb, 0xbf], 'a UTF-8 byte-order mark');
    const csv = new TextDecoder().decode(bytes); // drops the mark
    assert.ok(csv.startsWith('handle,name,status,collection'));
    const line = csv.split('\r\n').find((row) => row.startsWith(`${piece.slug},`))!;
    assert.ok(line, 'the product is exported');
    assert.ok(line.includes(`"'=HYPERLINK(""https://evil.example"") ${RUN}"`), line);
  });

  it('imports only from administrators, only as text/csv', async () => {
    const csv = `handle,name,price\n${newHandle},Lamp,10`;
    assert.equal((await importCsv(anon, csv)).status, 401);
    assert.equal((await importCsv(B.client, csv)).status, 403);
    assert.equal((await importCsv(tools.client, csv, false, 'text/plain')).status, 415);
    assert.equal((await importCsv(tools.client, csv, false, 'application/json')).status, 415);
    const [none] = await sql`select id from products where slug = ${newHandle}`;
    assert.equal(none, undefined);
  });

  it('previews without writing, refuses a file with any invalid row, then applies exactly the plan', async () => {
    const header =
      'handle,name,status,collection,option1_name,option1_value,sku,price,stock,variant_active';
    const rows = [
      `${newHandle},CSV Lamp ${RUN},draft,${collectionSlug},Colour,Black,,45.00,4,yes`,
      `${newHandle},,,,,White,,45.00,2,yes`,
      `${piece.slug},Renamed ${RUN},active,${collectionSlug},,,SEC-${RUN}-CSV,14.50,9,yes`,
    ];
    const valid = [header, ...rows].join('\n');

    const preview = await importCsv(tools.client, valid);
    assert.equal(preview.status, 200);
    const { plan } = (await preview.json()) as { plan: any };
    assert.deepEqual(plan.summary, { create: 1, update: 1, unchanged: 0, invalid: 0 });
    assert.equal((await sql`select id from products where slug = ${newHandle}`).length, 0);
    assert.equal(await stockOf(piece.id), 3, 'a preview writes nothing');

    const invalid = await importCsv(
      tools.client,
      `${valid}\nsec-${RUN}-bad,Bad,draft,,,,,0,1,yes`,
      true
    );
    assert.equal(invalid.status, 400);
    assert.equal((await sql`select id from products where slug = ${newHandle}`).length, 0);
    assert.equal(await stockOf(piece.id), 3, 'nothing applied when any row is invalid');

    const applied = await importCsv(tools.client, valid, true);
    assert.equal(applied.status, 200);
    const { results } = (await applied.json()) as { results: { handle: string; action: string }[] };
    assert.deepEqual(
      results.map((r) => [r.handle, r.action]).sort(),
      [
        [newHandle, 'created'],
        [piece.slug, 'updated'],
      ].sort()
    );

    const [lamp] =
      await sql`select p.id, p.status, count(v.id)::int as variants, sum(v.stock)::int as stock from products p join product_variants v on v.product_id = p.id where p.slug = ${newHandle} group by p.id`;
    assert.deepEqual([lamp.status, lamp.variants, lamp.stock], ['draft', 2, 6]);
    testProductIds.push(lamp.id);
    const [edited] =
      await sql`select p.name, v.price, v.stock from products p join product_variants v on v.product_id = p.id where p.id = ${piece.id}`;
    assert.deepEqual(
      [edited.name, Number(edited.price), edited.stock],
      [`Renamed ${RUN}`, 14.5, 9]
    );
    const [moved] =
      await sql`select action, reason, changes from admin_events where entity_id = ${piece.variant} order by created_at desc limit 1`;
    assert.deepEqual(
      [moved.action, moved.reason, moved.changes.stock],
      ['inventory.add', 'CSV import', [3, 9]]
    );

    const again = await importCsv(tools.client, valid, true);
    const repeat = (await again.json()) as { plan: any; results: unknown[] };
    assert.equal(repeat.plan.summary.unchanged, 2, 'importing the same file twice changes nothing');
    assert.deepEqual(repeat.results, []);
  });

  it('shows customers to administrators only', async () => {
    assert.equal((await B.client.page('/admin/customers')).status, 404);
    assert.equal((await B.client.page(`/admin/customers/${A.id}`)).status, 404);
    const list = await tools.client.page(`/admin/customers?q=${encodeURIComponent(A.email)}`);
    assert.equal(list.status, 200);
    assert.ok((await list.text()).includes(A.email));
    const detail = await tools.client.page(`/admin/customers/${A.id}`);
    assert.equal(detail.status, 200);
    assert.ok((await detail.text()).includes(A.email));
    assert.equal((await tools.client.page(`/admin/customers/${randomUUID()}`)).status, 404);
    assert.equal((await tools.client.page('/admin/customers/not-an-id')).status, 404);
  });

  it('deletes only unused stored images, for administrators only', async () => {
    assert.equal(
      (await B.client.json('DELETE', '/api/admin/media', { url: '/media/x' })).status,
      403
    );
    assert.equal(
      (await tools.client.json('DELETE', '/api/admin/media', { url: '/media/x' })).status,
      404
    );
    assert.equal(
      (await tools.client.json('DELETE', '/api/admin/media', { url: '/media/x', force: true }))
        .status,
      400
    );
    assert.equal(
      (await tools.client.json('DELETE', '/api/admin/media', { url: '/images/hero.webp' })).status,
      404,
      'repository images are never deleted'
    );
    const stored = await upload(
      tools.client,
      '/api/admin/media',
      imageForm(png(64, 64), 'a.png', 'image/png')
    );
    if (stored.status === 503) return; // no image storage configured for this run
    assert.equal(stored.status, 201);
    const url = stored.data.image.url as string;
    assert.equal((await tools.client.page('/admin/media')).status, 200);
    assert.equal((await B.client.page('/admin/media')).status, 404);

    const [category] = await sql`select image from categories where id = ${CATEGORY}`;
    await sql`update categories set image = ${url} where id = ${CATEGORY}`;
    try {
      const inUse = await tools.client.json('DELETE', '/api/admin/media', { url });
      assert.equal(inUse.status, 409);
      assert.equal(inUse.data!.code, 'IN_USE');
      assert.equal((await fetch(`${BASE}${url}`)).status, 200);
    } finally {
      await sql`update categories set image = ${category.image} where id = ${CATEGORY}`;
    }
    assert.equal((await tools.client.json('DELETE', '/api/admin/media', { url })).status, 200);
    assert.equal((await fetch(`${BASE}${url}`)).status, 404);
    const [event] =
      await sql`select action from admin_events where actor_id = ${tools.id} and action = 'media.delete'`;
    assert.ok(event, 'the deletion is in the activity log');
  });

  it('emails the store about a paid order only when Settings asks for it', async () => {
    const { withDefaults } = await import('../../app/lib/settings');
    const [row] = await sql`select settings from store_settings where id = 1`;
    const original = withDefaults(row?.settings);
    const owner = `owner-${RUN}@store.test`;
    const save = (newOrders: boolean) =>
      tools.client.json('PUT', '/api/admin/settings', {
        ...original,
        contactEmail: owner,
        notifications: { newOrders },
      });
    const buyer = await createUser('owner-alert');
    createdUserIds.push(buyer.id);
    try {
      assert.equal((await save(true)).status, 200);
      const { orderId } = await placeOrder(buyer, 1);
      const [alert] = await emailsTo(owner, orderId);
      assert.ok(alert, 'the owner was emailed');
      assert.match(alert.subject, new RegExp(`^New order ${orderId.slice(0, 8).toUpperCase()} — `));
      const customer = (await emailsTo(buyer.email, orderId))[0] as { text: string; html?: string };
      assert.match(customer.html ?? '', /<a href="[^"]+\/orders\//, 'customer emails carry HTML');

      assert.equal((await save(false)).status, 200);
      const since = Date.now();
      const second = await placeOrder(buyer, 1);
      await emailsTo(buyer.email, second.orderId, { since }); // the customer's, sent alongside
      await new Promise((resolve) => setTimeout(resolve, 1500));
      assert.equal((await emailsTo(owner, second.orderId, { since, atLeast: 0 })).length, 0);
    } finally {
      await tools.client.json('PUT', '/api/admin/settings', original);
    }
  });
});

// --- First run: the owner setup code and the sample catalogue

const SETUP_TOKEN = process.env.OWNER_SETUP_TOKEN?.trim() ?? '';

describe('first run', () => {
  it('refuses the setup code to visitors, wrong codes and stores that already have an admin', async () => {
    const setup = (client: Client, body: unknown) => client.json('POST', '/api/admin/setup', body);
    assert.equal((await setup(anon, { token: 'x' })).status, 401);
    const visitor = await createUser('setup-visitor');
    createdUserIds.push(visitor.id);
    if (!SETUP_TOKEN) {
      // Off unless OWNER_SETUP_TOKEN is set: the route and the page do not exist.
      assert.equal((await setup(visitor.client, { token: 'x' })).status, 404);
      assert.equal((await visitor.client.page('/admin/setup')).status, 404);
      return;
    }
    assert.equal((await setup(visitor.client, {})).status, 400);
    assert.equal((await setup(visitor.client, { token: SETUP_TOKEN, extra: 1 })).status, 400);
    assert.equal((await setup(visitor.client, { token: 'a'.repeat(201) })).status, 400);
    const wrong = await setup(visitor.client, { token: `${SETUP_TOKEN}x` });
    assert.equal(wrong.status, 403);
    assert.ok(!JSON.stringify(wrong.data).includes(SETUP_TOKEN), 'the code is never echoed');
    // The development database already has administrators: the right code is refused too.
    const right = await setup(visitor.client, { token: SETUP_TOKEN });
    assert.equal(right.status, 409);
    assert.equal(right.data!.code, 'HAS_ADMIN');
    const [{ admin }] =
      await sql`select exists (select 1 from user_roles ur join roles r on r.id = ur.role_id where ur.user_id = ${visitor.id} and r.name = 'admin') as admin`;
    assert.equal(admin, false);

    const page = await visitor.client.page('/admin/setup');
    assert.equal(page.status, 200);
    assert.match(await page.text(), /already has an administrator/);
    const signedOut = await anon.page('/admin/setup');
    assert.ok([302, 303, 307].includes(signedOut.status));
    assert.match(signedOut.headers.get('location') ?? '', /\/auth\?redirectTo=%2Fadmin%2Fsetup/);
  });

  it('rate-limits setup code attempts per account', async (t) => {
    if (!SETUP_TOKEN) return t.skip('OWNER_SETUP_TOKEN is not set');
    const guesser = await createUser('setup-guesser');
    createdUserIds.push(guesser.id);
    const statuses: number[] = [];
    for (let i = 0; i < 6; i += 1) {
      statuses.push(
        (await guesser.client.json('POST', '/api/admin/setup', { token: `guess-${i}` })).status
      );
    }
    assert.deepEqual(statuses.slice(0, 5), [403, 403, 403, 403, 403]);
    assert.equal(statuses[5], 429);
  });

  it('loads the sample catalogue only for an administrator, and only into an empty store', async () => {
    const customer = await createUser('sample-customer');
    createdUserIds.push(customer.id);
    assert.equal((await anon.json('POST', '/api/admin/sample-catalogue')).status, 401);
    assert.equal((await customer.client.json('POST', '/api/admin/sample-catalogue')).status, 403);
    const admin = await createUser('sample-admin');
    createdUserIds.push(admin.id);
    await sql`insert into user_roles (user_id, role_id) select ${admin.id}, id from roles where name = 'admin'`;
    const [{ before }] = await sql`select count(*)::int as before from products`;
    const refused = await admin.client.json('POST', '/api/admin/sample-catalogue');
    assert.equal(refused.status, 409);
    assert.equal(refused.data!.code, 'NOT_EMPTY');
    const [{ after }] = await sql`select count(*)::int as after from products`;
    assert.equal(after, before);
  });
});

// --- Studio team (administrators manage administrators)

describe('studio team', () => {
  let lead: Awaited<ReturnType<typeof createUser>>;
  let candidate: Awaited<ReturnType<typeof createUser>>;
  let customer: Awaited<ReturnType<typeof createUser>>;
  const isAdmin = async (client: Client) =>
    (await client.json('GET', '/api/admin/orders')).status === 200;
  const events = (action: string, entityId: string) =>
    sql`select actor_id, changes from admin_events where action = ${action} and entity_id = ${entityId}`;

  before(async () => {
    lead = await createUser('team-lead');
    candidate = await createUser('team-new');
    customer = await createUser('team-customer');
    createdUserIds.push(lead.id, candidate.id, customer.id);
    await sql`insert into user_roles (user_id, role_id) select ${lead.id}, id from roles where name = 'admin'`;
  });

  it('only administrators can add or remove administrators', async () => {
    assert.equal(
      (await anon.json('POST', '/api/admin/team', { email: customer.email })).status,
      401
    );
    assert.equal(
      (await customer.client.json('POST', '/api/admin/team', { email: customer.email })).status,
      403
    );
    assert.equal((await customer.client.json('DELETE', `/api/admin/team/${lead.id}`)).status, 403);
    assert.equal(await isAdmin(customer.client), false);
    assert.equal(await isAdmin(lead.client), true);
  });

  it('the Team page is for administrators only', async () => {
    const visitor = await anon.page('/admin/team');
    assert.equal(visitor.status, 307);
    assert.match(visitor.headers.get('location') ?? '', /\/auth\?redirectTo=%2Fadmin%2Fteam/);
    assert.equal((await customer.client.page('/admin/team')).status, 404);
    const page = await lead.client.page('/admin/team');
    assert.equal(page.status, 200);
    assert.ok((await page.text()).includes(lead.email));
  });

  it('refuses unknown fields, bad addresses, unknown accounts and unconfirmed emails', async () => {
    const add = (body: unknown) => lead.client.json('POST', '/api/admin/team', body);
    assert.equal((await add({ email: candidate.email, role: 'owner' })).status, 400);
    assert.equal((await add({ email: 'not-an-email' })).status, 400);
    assert.equal((await add({ email: `nobody-${RUN}@store.test` })).status, 404);
    const unconfirmed = await add({ email: candidate.email });
    assert.equal(unconfirmed.status, 409);
    assert.match(JSON.stringify(unconfirmed.data), /not confirmed/);
    assert.equal(await isAdmin(candidate.client), false);
  });

  it('adds a confirmed account, which can use the studio at once, and records who did it', async () => {
    await sql`update profiles set email_verified_at = now() where id = ${candidate.id}`;
    const added = await lead.client.json('POST', '/api/admin/team', {
      email: `  ${candidate.email.toUpperCase()} `,
    });
    assert.equal(added.status, 201, JSON.stringify(added.data));
    assert.equal(await isAdmin(candidate.client), true);
    const again = await lead.client.json('POST', '/api/admin/team', { email: candidate.email });
    assert.equal(again.status, 409);
    const logged = await events('team.add', candidate.id);
    assert.equal(logged.length, 1);
    assert.equal(logged[0].actor_id, lead.id);
    assert.equal((logged[0].changes as { email: string }).email, candidate.email);
  });

  it('nobody can remove themselves', async () => {
    const self = await lead.client.json('DELETE', `/api/admin/team/${lead.id}`);
    assert.equal(self.status, 409);
    assert.equal(await isAdmin(lead.client), true);
  });

  it('removing an administrator takes effect on their next request and is recorded', async () => {
    const removed = await lead.client.json('DELETE', `/api/admin/team/${candidate.id}`);
    assert.equal(removed.status, 200, JSON.stringify(removed.data));
    assert.equal(await isAdmin(candidate.client), false);
    assert.equal((await candidate.client.page('/admin/team')).status, 404);
    const logged = await events('team.remove', candidate.id);
    assert.equal(logged.length, 1);
    assert.equal(logged[0].actor_id, lead.id);
    assert.equal((await lead.client.json('DELETE', `/api/admin/team/${candidate.id}`)).status, 404);
    assert.equal((await lead.client.json('DELETE', '/api/admin/team/not-a-uuid')).status, 404);
  });
});

// --- Hardening from the security review

describe('hardening from the security review', () => {
  let shopper: Awaited<ReturnType<typeof createUser>>;
  let reviewer: Awaited<ReturnType<typeof createUser>>;

  before(async () => {
    shopper = await createUser('review-shopper');
    reviewer = await createUser('review-admin');
    createdUserIds.push(shopper.id, reviewer.id);
    await sql`insert into user_roles (user_id, role_id) select ${reviewer.id}, id from roles where name = 'admin'`;
  });

  it('product text cannot close the structured-data script', async () => {
    const created = await reviewer.client.json('POST', '/api/admin/products', {
      name: `Lamp ${RUN} </script><script>alert(1)</script>`,
      description: '</script><script>alert(2)</script>',
      status: 'active',
      category_id: CATEGORY,
      variants: [{ price: '12.00', stock: 3 }],
    });
    assert.equal(created.status, 201, JSON.stringify(created.data));
    testProductIds.push(created.data!.product.id);
    const [{ slug }] = await sql`select slug from products where id = ${created.data!.product.id}`;
    const html = await (await anon.page(`/products/${slug}`)).text();
    assert.ok(html.includes('application/ld+json'));
    assert.ok(!html.includes('<script>alert('), 'script injected into the page');
  });

  it('malformed ids are not-found, not server errors', async () => {
    assert.equal((await shopper.client.json('GET', '/api/orders/not-a-uuid')).status, 404);
    assert.equal((await shopper.client.json('DELETE', '/api/cart?variant_id=nope')).status, 404);
    assert.equal(
      (await shopper.client.json('DELETE', '/api/wishlist?product_id=nope')).status,
      400
    );
  });

  it('profile fields refuse control characters', async () => {
    const bad = await shopper.client.json('PATCH', '/api/me', { city: 'Port\u0000land' });
    assert.equal(bad.status, 400);
    const fine = await shopper.client.json('PATCH', '/api/me', { city: 'Portland' });
    assert.equal(fine.status, 200, JSON.stringify(fine.data));
  });

  it('deleting a review as an administrator is recorded', async () => {
    const [review] = await sql`
      insert into reviews (product_id, user_id, rating, comment)
      values (${CHEAP.id}, ${shopper.id}, 5, ${`Lovely ${RUN}`}) returning id`;
    const removed = await reviewer.client.json(
      'DELETE',
      `/api/products/${CHEAP.id}/reviews?review=${review.id}`
    );
    assert.equal(removed.status, 200, JSON.stringify(removed.data));
    const [{ n }] =
      await sql`select count(*)::int as n from admin_events where action = 'review.delete' and entity_id = ${review.id} and actor_id = ${reviewer.id}`;
    assert.equal(n, 1);
  });
});

// --- Rate limiting (enforced, with Retry-After)

describe('rate limiting', () => {
  it('locks password sign-in for an account after 10 attempts, even with the right password', async () => {
    const user = await createUser('ratelimit'); // its successful sign-in is attempt 1
    createdUserIds.push(user.id);
    for (let attempt = 2; attempt <= 10; attempt++) {
      const result = await new Client().signIn(user.email, 'wrong-password');
      assert.equal(result.code, 'credentials', `attempt ${attempt}`);
    }
    const blocked = await new Client().signIn(user.email, user.password);
    assert.equal(blocked.ok, false);
    assert.equal(blocked.code, 'rate_limited');
  });

  it('limits sign-in attempts per IP across accounts after 20', async () => {
    const client = new Client();
    for (let attempt = 1; attempt <= 20; attempt++) {
      const result = await client.signIn(`nobody-${RUN}-${attempt}@store.test`, 'whatever-123');
      assert.equal(result.code, 'credentials', `attempt ${attempt}`);
    }
    assert.equal(
      (await client.signIn(`nobody-${RUN}-21@store.test`, 'whatever-123')).code,
      'rate_limited'
    );
  });

  it('limits sign-up per IP (5 per hour)', async () => {
    const client = new Client();
    for (let attempt = 1; attempt <= 5; attempt++) {
      assert.equal((await client.json('POST', '/api/auth/signup', { email: 'bad' })).status, 400);
    }
    const blocked = await client.json('POST', '/api/auth/signup', { email: 'bad' });
    assert.equal(blocked.status, 429);
    assert.ok(Number(blocked.headers.get('retry-after')) > 0);
  });

  it('limits password reset requests per email (3 per hour)', async () => {
    const email = `nobody-rl-${RUN}@store.test`;
    for (let attempt = 1; attempt <= 3; attempt++) {
      const response = await new Client().json('POST', '/api/auth/password-reset', { email });
      assert.equal(response.status, 202, `attempt ${attempt}`);
    }
    const blocked = await new Client().json('POST', '/api/auth/password-reset', { email });
    assert.equal(blocked.status, 429);
  });

  it('limits contact submissions per IP (5 per 10 minutes)', async () => {
    const client = new Client();
    for (let attempt = 1; attempt <= 5; attempt++) {
      assert.equal((await client.json('POST', '/api/contact', {})).status, 400);
    }
    assert.equal((await client.json('POST', '/api/contact', {})).status, 429);
  });

  it('limits order recording per user (10 per 10 minutes)', async () => {
    const user = await createUser('orders-rl');
    createdUserIds.push(user.id);
    for (let attempt = 1; attempt <= 10; attempt++) {
      const response = await user.client.json('POST', '/api/orders', { payment_intent_id: 'bad' });
      assert.equal(response.status, 400, `attempt ${attempt}`);
    }
    assert.equal(
      (await user.client.json('POST', '/api/orders', { payment_intent_id: 'bad' })).status,
      429
    );
  });
});
