# Roadmap

## Status

A complete single-currency store: catalogue with variants, cart, Stripe checkout with strictly
limited discount codes, accounts, orders with shipping, tracking and refunds, reviews and stock
alerts. The admin studio covers products (with CSV import and export), stock, collections,
orders, customers, discounts, messages, media and the store's name, theme, home page and texts,
with an activity log of every change. First-run setup (environment check, owner setup code,
sample catalogue, setup checklist) needs no code edits. Deploys with vibe-deploy, custom domain
included.

## Known limitations

- **One currency per store**, two-decimal currencies only (`NEXT_PUBLIC_STORE_CURRENCY`). No
  zero-decimal currencies (JPY, KRW) or multi-currency pricing.
- **No tax calculation.** Prices are charged as entered. Stripe Tax can be added to the
  PaymentIntent if you need it.
- **Shipping is one flat rate** with an optional free-shipping threshold; no zones, weights or
  carrier rates.
- **Discount limits are per code, not per customer.** A code's usage limit is strict (see
  SECURITY.md), but one customer can use a code on several orders.
- **One admin role**: every admin can do everything.
- **English interface.** Visitor-facing store texts are editable; interface wording (buttons,
  errors) is in the code.
- The **newsletter form** records sign-ups (as contact messages of kind `newsletter`); connect
  an email marketing tool to send campaigns.
- **Refunds from the studio** are full refunds: cancelling an unshipped order (which restocks it)
  or refunding a shipped one (returned products are restocked by hand in Inventory). Partial
  refunds are made in the Stripe dashboard; the store records them through the
  `charge.refunded` webhook.
- **Sign-in is required to check out** (no guest checkout). Orders belong to an account, which
  gives customers their order history, tracking and reviews, and keeps order access simple to
  secure. Guest checkout would need a signed order link in place of the account check.

## Ideas

- Shipping zones and rates per country
- Stripe Tax
- Gift cards and automatic discounts (no code)
- Staff roles (orders-only, catalogue-only)
- Multiple languages
- Custom pages (FAQ, size guide) edited in the studio
- Images in the CSV import (by URL, fetched and re-encoded)
- Abandoned-cart emails
