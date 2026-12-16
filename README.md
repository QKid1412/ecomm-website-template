# Ecommerce website template

**A complete online store you can make your own without editing code.**

Clone it, deploy it with one command, and run the shop from its admin studio: the store name,
theme, every visitor-facing text, products and their images, collections, stock, discount codes,
orders and shipping. Nothing in the code names a brand; a fresh install opens as a neutral sample
store you replace from the studio.

Built with **Next.js 15** (App Router), **React 19**, **TypeScript**, **Tailwind CSS**,
**Neon Postgres** + **Drizzle**, **Auth.js**, **Stripe**, **Cloudflare R2** and **Resend**.
Deploys to **Vercel** with [vibe-deploy](deployment-guide.md#deploy-with-vibe-deploy), custom
domain included.

## Start here

1. **Use this template** on GitHub (or fork it), then clone your copy.
2. **Run it locally** ([development-guide.md](development-guide.md#local-setup)):
   `cp .env.example .env.local`, add a Neon database URL and `AUTH_SECRET`, then
   `npm install && npm run db:migrate && npm run db:seed && npm run dev`.
3. **Make it yours:** sign up with the email you put in `OWNER_EMAIL`, confirm it, and open
   `/admin`. Set the name, theme and texts under **Settings**; replace the sample products under
   **Products**; add codes under **Discounts**.
4. **Deploy** ([deployment-guide.md](deployment-guide.md)): `vibe-deploy deploy` creates the
   GitHub repository, Vercel project, Neon database, Stripe webhook, R2 bucket and Resend sender,
   sets every environment variable and runs the migrations.
5. **Add your domain:** `npm run domain:add -- shop.example.com`, create the DNS records it
   prints, then `vibe-deploy deploy` once more.
6. **Optional: a theme of your own** — see [customization-guide.md](customization-guide.md), or
   ask an AI coding agent: *"Read customization-guide.md and add a theme called `terracotta`:
   warm sand, terracotta buttons and an olive accent."*

| Doc | For |
| --- | --- |
| [deployment-guide.md](deployment-guide.md) | vibe-deploy, custom domains, Stripe live mode, email, costs |
| [admin-guide.md](admin-guide.md) | Running the store: products, stock, orders and refunds, discounts |
| [customization-guide.md](customization-guide.md) | Settings, themes, fonts, texts, adding a theme preset |
| [development-guide.md](development-guide.md) | Local setup, architecture, tests, extending |
| [troubleshooting.md](troubleshooting.md) | Studio access, email, payments, images, database, sign-in |
| [SECURITY.md](SECURITY.md) | What is protected and how; reporting a problem |
| [ROADMAP.md](ROADMAP.md) | Status, known limitations, ideas |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Reporting bugs, making changes, the checks a pull request passes |

## What's included

**Storefront**

- Home page built from ten predefined sections the owner shows, hides, reorders and edits: banner
  (with optional photograph and links), chosen products and collections, latest products, story
  steps, quote, image and text, testimonials, promises and newsletter
- Shop with search, filters, sorting and paging kept in the URL, collections, product pages with
  a full-screen gallery, image descriptions, options
  (e.g. colour, size; sold-out choices marked) and per-variant stock, related products and structured data (JSON-LD)
- Search, wishlist, cart drawer, free-shipping progress, saved bag across devices
- Checkout with Stripe Payment Element, discount codes, saved addresses
- Accounts: email + password (with email confirmation and password reset) and optional Google
  sign-in; order history; reviews from customers whose order was delivered; back-in-stock alerts
- Policy pages (shipping, returns, privacy, terms) written in the studio; social links in the footer
- SEO: per-page metadata, canonical URLs, sitemap, robots, Open Graph with a share image, product,
  store and breadcrumb structured data, search-engine fields for products and collections

**Admin studio** (`/admin`)

- **Overview:** orders to ship, revenue (30 days and all time, with its definition), best sellers,
  low stock, open messages and recent activity
- **Products:** create, edit, publish, archive; options and variants; SKUs; images (upload,
  reorder, replace, describe); stock changes only by add/remove with a reason; preview before
  publishing; CSV export and import (previewed, validated like the editor) for bulk edits
- **Inventory:** stock for every variant with low/out-of-stock filters, 30-day sales, what waits
  to be packed, and recent stock changes
- **Collections:** create, rename, reorder, cover images, search-engine fields; deleting one moves its
  products; collections with nothing on sale stay off the storefront lists
- **Orders:** search and paging; an order page with ship (carrier and tracking number, emailed to
  the customer), deliver, cancel (refund and restock) or refund after shipping (with a reason),
  tracking corrections, internal notes and the full history
- **Customers:** every account with its orders, amount spent and last order
- **Messages:** the contact-form inbox (open/handled) and newsletter sign-ups
- **Media:** every stored image, where it is used, and removal of unused ones
- **Discounts:** percent or fixed codes with minimum order, start/end dates and usage limits
- **Team:** add an administrator by the email of a confirmed account, or remove one; changes apply
  on their next request and are logged
- **Settings:** store name, logo, browser icon and share image; theme (5 presets, background,
  button and accent colours checked for contrast, corners, fonts); home-page sections; about and
  policy pages; social links; shipping rates; low-stock level; SEO — previewed on the real store
  at desktop and phone width before publishing
- An activity log of every studio change, including order moves and refunds made in Stripe
- Emails in text and HTML from the store's name, and an email to the store for every paid order

**Built to be safe by default**

- Prices, discounts and shipping are always computed on the server and verified against what
  Stripe charged; the browser only ever sends product ids, quantities and a code
- Rate limits, revocable sessions, CSRF-safe auth, strict input validation, images re-encoded
  on upload, private image bucket
- A security test suite that runs the real app against a development database

## Commands

| Command | Does |
| --- | --- |
| `npm run dev` | Development server on <http://localhost:3000> |
| `npm run build` / `npm start` | Production build / serve it |
| `npm run typecheck` · `lint` · `format` | Checks |
| `npm run env:check` | Which environment variables are missing or wrong (never prints values) |
| `npm test` | Unit tests (no database or network) |
| `npm run test:security` | Security suite against a running dev server and a development database |
| `npm run db:migrate` | Apply migrations |
| `npm run db:seed` | Add the sample catalogue to a development database (idempotent; refuses production — use the studio's **Load sample catalogue**) |
| `npm run db:grant-admin -- <email>` | Make an account an admin from the command line (`--revoke` to undo); the studio's **Team** page does the same |
| `npm run db:verify` | Check the database matches the schema |
| `npm run domain:add -- <domain>` | Connect a custom domain on Vercel |

## Contributing and license

Contributions are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md). Released under the
[MIT License](LICENSE).
