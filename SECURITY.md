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
shipping. The Stripe webhook verifies its signature and applies the same checks.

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
rate-limited. Every change is recorded in an activity log with the admin's id and what changed.
The owner bootstrap (`OWNER_EMAIL`) grants admin only to that address once it is verified.

**Input.** Every API body is parsed against an allow-list of fields; unknown fields are refused.
Store settings are validated as a whole document. Uploaded images are decoded and re-encoded to
WebP (dropping metadata and anything that is not an image) and stored under random names in a
private bucket.

**Headers.** HSTS, a Content Security Policy, `X-Frame-Options`, `nosniff` and a strict
referrer policy are set in `middleware.ts`. Links in emails use `NEXT_PUBLIC_APP_URL`, never the
request's host header.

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
