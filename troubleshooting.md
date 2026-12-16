# Troubleshooting

Start with `npm run env:check` (or, for production,
`npm run env:check -- --file .env.production.local --production` after
`vercel env pull .env.production.local`). It names every missing or malformed variable without
printing values. The deployed site runs the same check when it starts and logs the result
(Vercel → Project → Logs).

## Getting into the studio

**`/admin` says "page not found".** The account isn't an admin yet.

- The account's email must equal `OWNER_EMAIL` (case doesn't matter) **and be confirmed**. Click
  the link in the confirmation email, or sign in with Google using that address. The admin role is
  granted at that moment.
- `OWNER_EMAIL` changed after deploying? Redeploy so the site sees the new value.
- No confirmation email? See below, or use the setup code: set `OWNER_SETUP_TOKEN` (24+
  characters), redeploy, open `/admin/setup` while signed in and enter it. It only works while
  the store has no admin.
- Another admin can add you on the studio's **Team** page (confirm your email first), or with
  `npm run db:grant-admin -- you@example.com`.

**`/admin/setup` says "This store already has an administrator".** The setup code only creates
the first admin. Ask that admin, or use `db:grant-admin` with access to the database.

## Email

**No emails arrive.**

- Locally without `RESEND_API_KEY`, nothing is sent: emails are printed in the terminal running
  `npm run dev`, or appended to the file named by `EMAIL_OUTBOX_FILE`.
- Until you verify a domain in Resend, Resend's sandbox sender delivers **only to the address of
  your Resend account**. Verify your domain in Resend, set `RESEND_FROM_EMAIL` to an address on it
  (`Your Store <hello@yourdomain.com>`), and redeploy.
- Check Resend → Logs for bounces, and the recipient's spam folder.

**"We could not send the email just now" when resending a confirmation link.** Resend refused
the email. The server log has Resend's reason (addresses removed); with the sandbox sender it is
usually "You can only send testing emails to your own email address". Verify a domain as above.
Meanwhile the owner can get into the studio with `OWNER_SETUP_TOKEN` (see above).

**"Sign in to confirm" after clicking a confirmation link.** By design: a link confirms only the
account it was sent for, and only while signed in to it, so nobody can sign up with someone
else's address and have them confirm it. Sign in from that page and the link finishes the job.

**Links in emails point to the wrong site.** They use `NEXT_PUBLIC_APP_URL`. After adding a
custom domain, run `vibe-deploy deploy` again so it switches to the domain.

## Payments

**The payment form doesn't appear at checkout.** `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` and
`STRIPE_SECRET_KEY` must both be set and from the same Stripe account and mode (both test or
both live). `NEXT_PUBLIC_` values are built into the site, so redeploy after changing one.

**A payment succeeded but the order is missing.** The checkout page records the order right after
payment and the Stripe webhook records it too, whichever comes first. If the customer closed the
tab, only the webhook is left. Check Stripe → Developers → Webhooks: the endpoint must be
`https://<your-domain>/api/webhooks/stripe` with the events `payment_intent.succeeded` and
`charge.refunded`, and its signing secret must equal `STRIPE_WEBHOOK_SECRET`. Stripe retries
failed deliveries; you can also resend an event from the dashboard.

**Test payments made locally or on a preview are refunded, or never become orders.** All
environments share one Stripe test account, and its webhook points at production. Payments are
tagged with the environment that created them (`PAYMENT_ENVIRONMENT`, else `VERCEL_ENV`, else
`development`) and each environment handles only its own, so check that the two deployments do
not report the same name. To receive webhooks locally, run
`stripe listen --forward-to localhost:3000/api/webhooks/stripe`.

**"Your checkout timed out".** Prices and discounts are held for a checkout for 45 minutes in
the browser; continue to payment again to see current prices. A payment completed more than an
hour after it started is refunded automatically.

**"Payment timed out" at checkout.** A checkout using a discount code with a usage limit holds the
code for 30 minutes. After that the payment is cancelled so the use goes back to the code. Start
checkout again.

**A code says it's used up, but there should be uses left.** Other customers are in checkout with
it (the studio shows "· N in checkout"). Holds end when they pay or after 30 minutes.

**A refund wasn't recorded.** The order page says so and offers **Retry refund**. Refunds made in
the Stripe dashboard arrive through the `charge.refunded` webhook (see above).

## Images

**Uploads fail.** In production all four `R2_*` variables must be set, the bucket must exist,
and the API token needs read and write access to it. Locally, set `LOCAL_MEDIA_DIR=.media` to
keep uploads on disk instead. Files must be JPEG, PNG, WebP or AVIF, 200–6000 px on each side,
at most 4 MB.

## Database

**Errors about missing columns or tables after updating.** A new migration hasn't been applied.
`git push` deploys on Vercel but doesn't migrate: run `vibe-deploy deploy`, or
`npm run db:migrate` with `DATABASE_URL` set to that database. `npm run db:verify` compares the
database with the schema and names what differs.

**A Vercel preview build fails with `relation "…" does not exist`.** Previews use their own
database branch, which Vercel's automatic preview builds do not migrate. Run
`vibe-deploy deploy --preview` once after adding a migration (it migrates the preview branch),
then redeploy the preview.

**`db:seed`, `db:seed-test-users` or `test:security` refuse to run.** They only run against a
database marked as development: set `APP_DB_ENV=development` in `.env.local`, and make sure
`DATABASE_URL` is not one of the endpoints in `PRODUCTION_DB_ENDPOINTS`. For a live store, use
**Load sample catalogue** in the studio instead of `db:seed`.

## Signing in

**"Too many attempts".** Sign-in, sign-up, password reset and other forms are rate-limited per
address and per account. Wait a few minutes and try again. Self-hosted behind your own proxy (nginx,
Caddy, a load balancer)? Set `TRUST_PROXY` to the number of proxies, otherwise every visitor
shares the proxy's address. In local development, `RATE_LIMIT_DISABLED=true` turns limits off.

**Signed out right after signing in, on `npm start` at `http://localhost`.** A production build
uses secure cookies, which browsers only keep over HTTPS. Use `npm run dev` locally, or put HTTPS
in front of `npm start`.

**Google sign-in fails with `redirect_uri_mismatch`.** Add
`https://<your-domain>/api/auth/callback/google` (and `http://localhost:3000/...` for local work)
to the OAuth client's authorised redirect URIs in Google Cloud.

**Everyone was signed out.** `AUTH_SECRET` changed. Sessions signed with the old secret are no
longer valid; signing in again fixes it.

## Building and CI

**The build fails while fetching fonts.** The template's fonts are files in `app/fonts`, loaded
with `next/font/local`, so builds need no network for them. If you added a font with
`next/font/google`, self-host it the same way (customization-guide.md → Add a font).

**CI skips the build step.** The build needs a database to prerender pages. Add a repository
secret `CI_DATABASE_URL` (a development branch, never production) to turn it on.

**The build fails with a list of variables.** `vibe.config.ts` lists required variables; a deploy
stops before building when one is missing. Set it with `vibe-deploy secrets set <NAME>` or in
Vercel, then deploy again.

## Still stuck?

Open an issue with the steps to reproduce, what you expected, what happened, and the output of
`npm run env:check` (it contains no secret values). Report security problems privately as
described in [SECURITY.md](SECURITY.md#reporting-a-problem).
