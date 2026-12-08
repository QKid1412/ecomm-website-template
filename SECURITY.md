# Security

## Reporting a problem

Please report vulnerabilities privately through GitHub's **Security → Report a vulnerability**
on this repository rather than in a public issue.

## What the template does

**Money is decided on the server.** The browser sends product variant ids, quantities, an
address and a discount code. Prices come from the database, discounts from the stored rule,
shipping from the store settings. The PaymentIntent records the lines, discount and shipping in
server-written metadata, and an order is recorded only if Stripe reports a succeeded payment,
owned by the signed-in customer, in the store's currency, for exactly lines − discount +
shipping. The Stripe webhook verifies its signature and applies the same checks. A payment
that has already been refunded in Stripe never becomes an order, and a verified payment that
cannot be recorded (no shipping address, account deleted) is refunded rather than kept.

**Refunds stay in step with Stripe.** Cancelling an unshipped order restocks it and refunds the
payment in full; refunding a shipped order (a return, with a reason) refunds in full without
restocking. Each happens once (Stripe idempotency keys, and the order records its refund only
once); order moves are checked against the allowed transitions in the same statement that makes
them.
Refunds made in the Stripe dashboard arrive through the `charge.refunded` webhook: a full refund
cancels and restocks an unshipped order, or marks a shipped one refunded; a partial refund is
recorded on the order without changing its status. The charge is always re-read from Stripe,
so a forged or replayed event cannot change an order.

**Discount codes** cannot be probed: every unusable code (unknown, inactive, expired, used up)
gets the same answer, and checks are rate-limited per account. A code with a usage limit can be
exceeded by checkouts already in progress when the limit is reached (each was valid when it
was priced); the redemption count is exact.

**Accounts.** Passwords are hashed with scrypt. Sign-in, sign-up, password reset and email
confirmation are rate-limited per IP and per account; responses do not reveal whether an email
has an account. Sessions are JWTs with a session id that sign-out and password reset revoke
server-side. Google accounts are linked to an existing profile only through a verified email,
and never to a password account whose email is unconfirmed.

**The studio.** Every admin route checks the role from the database (not the session) and is
rate-limited. Every change — catalogue, stock, settings, discounts and order status, including
cancellations and refunds — is recorded in an activity log with who made it (an admin, or
`stripe` for dashboard refunds) and what changed, in the same database statement as the
change itself.
The owner bootstrap (`OWNER_EMAIL`) grants admin only to that address once it is verified.
The fallback setup code (`OWNER_SETUP_TOKEN`, 24+ characters) is off unless set, works only
while the store has no administrator (checked in the same statement that grants the role),
is compared in constant time, is rate-limited per account and per IP, is never echoed, and the
claim is logged. The studio reminds the owner to remove it once they are in.

**Input.** Studio and account bodies (products, collections, discounts, settings, stock,
order status, profile, contact) are parsed against an allow-list of fields; unknown fields are
refused and lengths are bounded. Checkout bodies are read field by field and everything that
decides money is recomputed on the server, so extra fields there have no effect. The database
enforces the rules that matter most: stock never below zero, valid order statuses, and bag
quantities from 1 to 99.
Store settings are validated as a whole document: their images must be ones the studio uploaded
(or files in `/public`), and their links paths on the site or `https://` addresses. Uploaded images
are decoded and re-encoded to WebP (dropping metadata and anything that is not an image) and
stored under random names in a private bucket. The settings preview uses Next.js draft mode,
which only an administrator can switch on; visitors never see unsaved settings, and prices,
shipping and emails always use the published settings.
The product CSV import is sent as `text/csv`, a type a cross-site form cannot send; it is
limited in size and rows, every product is built into the editor's own request and checked by
the same validator, and nothing is written unless every row is valid. Exported cells that a
spreadsheet would run as a formula are prefixed with `'`. Stored images are deleted from the
media library only when nothing — product, collection, settings or an unsaved preview — uses
them. HTML emails are made from the plain text with every value escaped.

**Headers.** HSTS, a Content Security Policy, `X-Frame-Options`, `nosniff` and a referrer
policy that sends only the origin to other sites are set in `middleware.ts`. Links in
emails use `NEXT_PUBLIC_APP_URL`, never the request's host header.

**Secrets.** No secret is committed: `.env*` files are ignored except `.env.example`, which holds
names only. vibe-deploy keeps credentials in the OS keychain.

## Your responsibilities

- Use a different `AUTH_SECRET` per environment, and never run the test tools
  (`db:seed-test-users`, `test:security`) against production — set `PRODUCTION_DB_ENDPOINTS`
  in development as a safety net.
- Keep dependencies updated (`npm audit`, Dependabot).
- Review who has the admin role from time to time.
- Publish a privacy policy and terms suited to where you sell; the template does not provide
  legal text.
