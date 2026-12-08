# Development guide

## Local setup

Requirements: **Node.js 20.9+** and a **Neon** project (free). Use a separate Neon **branch** for
development, never the production database.

```bash
npm install
cp .env.example .env.local
```

In `.env.local` set at least:

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Your development branch's pooled connection string |
| `AUTH_SECRET` | Output of `npx auth secret` |
| `OWNER_EMAIL` | Your email (becomes admin once confirmed) |
| `NEXT_PUBLIC_APP_URL` | `http://localhost:3000` |
| `LOCAL_MEDIA_DIR` | `.media` — uploaded images are kept here instead of R2 |
| `STRIPE_SECRET_KEY`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Stripe **test** keys |
| `STRIPE_WEBHOOK_SECRET` | From `stripe listen --forward-to localhost:3000/api/webhooks/stripe`, or any `whsec_…` value if you only use the checkout page's own confirmation |

Then:

```bash
npm run env:check      # names anything missing or malformed (never prints values)
npm run db:migrate     # create the tables
npm run db:seed        # sample collections and products (optional, idempotent)
npm run dev            # http://localhost:3000
```

Without `RESEND_API_KEY`, emails (confirmation links, password resets, receipts) are printed in
the terminal, or appended to `EMAIL_OUTBOX_FILE` if set. Sign up with `OWNER_EMAIL`, open the
confirmation link from the terminal, and `/admin` opens. The same check runs when the server
starts (`instrumentation.ts`) and lists problems in the terminal. `npm run db:seed` refuses a
database listed in `PRODUCTION_DB_ENDPOINTS` or a Vercel production build; a live store loads
the sample catalogue from the studio overview instead.

## Architecture

```
app/
  (pages)            Storefront routes: /, /shop, /collections, /products/[slug], /cart,
                     /checkout, /account, /orders, /wishlist, /about, /contact, /auth
  admin/(studio)/    The studio: overview, products, inventory, collections, orders, customers,
                     discounts, messages, media, settings (one layout and admin gate)
  admin/setup        First-admin setup with OWNER_SETUP_TOKEN (outside the studio gate)
  api/               Route handlers (JSON). /api/admin/* for the studio
  media/[...key]     Serves uploaded images from R2 (or LOCAL_MEDIA_DIR)
  components/        UI; components/studio for the admin, components/ui for primitives
  db/                schema.ts (Drizzle), migrations/, queries/, seed scripts, verify
  lib/
    settings.ts      Store settings: type, defaults, validation (pure)
    themes.ts        Theme presets → CSS variables (pure)
    checkout/        Pricing, discounts, quotes, Stripe metadata, order fulfilment
    auth/            Auth.js config, password accounts, recovery, owner bootstrap
    images/          Upload validation (sharp) and storage (R2 / local)
    studio/          Studio input parsers (pure) and cache refresh
middleware.ts        Security headers on every response, refuses cross-site API writes, redirects
                     signed-out visitors from private pages
instrumentation.ts   Logs the environment check when the server starts
```

**Data.** Neon over HTTP (`@neondatabase/serverless` + Drizzle). `db.batch([...])` runs as one
transaction; multi-step writes (orders, stock moves, studio edits plus their activity record)
use it, or a single statement with data-modifying CTEs.

**Settings.** `store_settings` holds one JSON document, validated by `parseSettings` on every
save and merged over the defaults on every read. `getSettings()` is cached
(`unstable_cache`, tag `settings`); studio saves call `refreshShop()`, which clears the settings
and catalogue tags and revalidates every page.

**Checkout.**

1. The browser sends variant ids, quantities, an address and optionally a discount code —
   never a price.
2. `quoteOrder` prices the lines from the database, applies the discount rule, and charges
   shipping (from Settings) on the discounted subtotal.
3. `/api/create-payment-intent` creates the Stripe PaymentIntent for exactly that amount and
   stores the lines, discount and shipping in its metadata. A discount code is reserved for that
   PaymentIntent (`discount_redemptions`, see `app/db/queries/discount-reservations.ts`); if
   the code's last use went to another checkout, the PaymentIntent is cancelled unstarted.
4. After payment, the order is recorded twice-safely: by the checkout page (`POST /api/orders`)
   and by the Stripe webhook, whichever comes first. Both verify the PaymentIntent (owner,
   status, currency, amount = lines − discount + shipping) before writing. Stock is decremented
   and the reservation turned into a redemption in the same transaction; if stock ran out, the
   payment is refunded and the reservation released.

**Auth.** Auth.js v5 with JWT sessions carrying a session id and sign-in time, so sessions can
be revoked server-side (sign-out, password reset). Roles are read from the database on every
request; `requireAdmin()` / `requireAdminWrite()` guard every studio route and page.

**Images.** Uploads are decoded and re-encoded to WebP by sharp (which also strips metadata),
stored under a random key per environment, and served from `/media/...`. Files no longer
referenced are deleted after the response.

## Tests

```bash
npm test                 # unit tests: pure modules, no database or network
npm run test:security    # the security suite (below)
npm run typecheck && npm run lint && npm run format:check
```

The **security suite** drives a running dev server like an attacker and a customer would: auth,
authorization, rate limits, checkout tampering, webhooks, the studio, images, discounts and
settings. It creates and deletes its own data, so it only runs against a database marked as
development:

```bash
# .env.local: APP_DB_ENV=development, TEST_USER_PASSWORD, TEST_ADMIN_PASSWORD,
#             STRIPE_WEBHOOK_SECRET, EMAIL_OUTBOX_FILE=.outbox.jsonl, LOCAL_MEDIA_DIR=.media
npm run db:seed-test-users
npm run dev                       # in another terminal
npm run test:security
```

The guard (`app/db/dev-guard.ts`) refuses when `APP_DB_ENV` is not `development`, in any
production build, and for any endpoint listed in `PRODUCTION_DB_ENDPOINTS`.

## Changing the schema

1. Edit `app/db/schema.ts`.
2. `npm run db:generate` — review the SQL in `app/db/migrations/`.
3. `npm run db:migrate` locally, `npm run db:verify` to compare the database with the schema.
4. Commit the migration. vibe-deploy applies it on the next deploy (and stops on destructive
   statements until you confirm).

## Extending

- **A new studio page:** a page under `app/admin/<name>/page.tsx` calling
  `requireAdminPage('/admin/<name>')`, an API under `app/api/admin/<name>/` calling
  `requireAdminWrite()`, a pure input parser in `app/lib/studio/` with unit tests, and a nav entry
  in `components/studio/StudioShell.tsx`. Record changes in `admin_events` in the same batch.
- **A new email:** compose it in a pure function (see `order-email.ts`) and send with
  `sendEmail()`.
- **A shipping rule beyond flat rate + free threshold:** change `shippingFor` in
  `app/lib/settings.ts` (and its settings fields); checkout, quotes and verification all use it.
