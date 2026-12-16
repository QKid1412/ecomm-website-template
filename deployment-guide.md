# Deployment guide

The store runs on **Vercel** (website and API), **Neon** (Postgres), **Stripe** (payments),
**Cloudflare R2** (product images) and **Resend** (email). All have free tiers that cover a small
store. [vibe-deploy](#deploy-with-vibe-deploy) sets all of them up in one command;
[by hand](#deploy-by-hand) works too.

- [Deploy with vibe-deploy](#deploy-with-vibe-deploy)
- [After the first deploy](#after-the-first-deploy)
- [Custom domain](#custom-domain)
- [Taking real payments](#taking-real-payments)
- [Deploy by hand](#deploy-by-hand)
- [Updating, backups and costs](#updating-backups-and-costs)

## Deploy with vibe-deploy

vibe-deploy reads [`vibe.config.ts`](vibe.config.ts) and, in order: creates or links the GitHub
repository and Vercel project, creates a Neon database, configures a Stripe webhook, an R2
bucket and Resend, writes every environment variable to Vercel, runs the database migrations,
builds, deploys and checks `/api/health`. Credentials stay in your operating system's keychain;
the config file only names services, so it is safe to commit.

1. **Install vibe-deploy** (Node.js 20.9+) and connect your accounts — see its
   *First Deployment* guide. You need accounts at GitHub, Vercel, Neon, Stripe, Cloudflare and
   Resend.
2. **Name your project.** In `vibe.config.ts` set `projectName` (it becomes the Vercel and Neon
   project names and the default `<name>.vercel.app` address) and `github.repository`
   (`your-user/your-repo`). Set `NEXT_PUBLIC_STORE_CURRENCY` under `env.public` if you don't sell
   in US dollars — before your first sale.
3. **Enter the store's own secrets** — values no provider can supply. They are kept in your
   keychain and written to Vercel at deploy time:

   ```bash
   vibe-deploy secrets set AUTH_SECRET          # paste the output of: npx auth secret
   vibe-deploy secrets set OWNER_EMAIL          # your email: this account becomes the admin
   vibe-deploy secrets set OWNER_SETUP_TOKEN    # optional fallback: a long random code (see below)
   vibe-deploy secrets set AUTH_GOOGLE_ID       # optional, with AUTH_GOOGLE_SECRET
   ```

   Make a setup code with
   `node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))"`.

4. **Preview, then deploy:**

   ```bash
   vibe-deploy deploy --dry-run
   vibe-deploy deploy
   ```

What vibe-deploy sets for you: `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `STRIPE_SECRET_KEY`,
`NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET` (for
`/api/webhooks/stripe`, events `payment_intent.succeeded` and `charge.refunded`), `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`,
`R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL` and
`NEXT_PUBLIC_APP_URL` (your custom domain once verified, otherwise the `.vercel.app` address).
The complete list, with what each one does, is in [`.env.example`](.env.example).
`vibe.config.ts` lists every variable the store needs under `env.required`, so a missing one
stops the deploy before the build rather than surfacing later at checkout or upload.

Good to know before the first deploy:

- **Fork or clone?** If the folder has a git `origin`, vibe-deploy deploys that repository and
  ignores `github.repository`. After forking, `origin` is your fork. After a plain clone of the
  template, run `git remote remove origin` first so vibe-deploy creates your own repository.
- **Pick a unique `projectName`.** Until you add a custom domain, the store's address is
  `https://<projectName>.vercel.app`; a common name may already be taken, and the Stripe
  webhook and email links would point at the wrong site. After the first deploy, check the
  address Vercel shows and the webhook URL in Stripe; if you add a domain later, run
  `vibe-deploy deploy` again so both follow it.
- **Migrations run only through vibe-deploy.** It backs up the database, then applies the
  committed migrations before each build. A plain `git push` also builds on Vercel but does not
  migrate, so deploy schema changes with `vibe-deploy deploy`.
- **Previews have their own database** (`database.neon.previewBranch`: a Neon branch copied from
  production when it is first created, so it may hold copies of real customers' data). Vercel
  builds a preview for every pushed branch and pull request **without migrating it**: after
  adding a migration, run `vibe-deploy deploy --preview` once, or the preview build fails on the
  missing tables. Stripe and R2 are shared with production: each payment is tagged with the
  environment that created it, so production's webhook leaves preview and local test payments
  alone (`PAYMENT_ENVIRONMENT` in [`.env.example`](.env.example)).
- **Check the configuration** at any time with `npm run env:check` (your `.env.local`), or
  against production's values: `vercel env pull .env.production.local`, then
  `npm run env:check -- --file .env.production.local --production`. It names what is missing or
  wrong and never prints a value. The deployed site logs the same check when it starts.

## After the first deploy

1. **Become the admin.** Open the store, sign up with your `OWNER_EMAIL` address and click the
   confirmation link emailed to you (or sign in with Google using that address). On that sign-in
   your account gets the admin role; open `/admin`.
   **Until you verify a domain in Resend, confirmation emails reach only the address you signed
   up to Resend with.** Use that address as `OWNER_EMAIL`, or set up Google sign-in, or verify
   your domain first (step 5).
   **Or use the setup code:** with `OWNER_SETUP_TOKEN` set, sign up with any address, open
   `/admin/setup` (the studio links to it) and enter the code. It works only while the store
   has no admin, is rate-limited and is recorded in the activity log. Remove the variable
   afterwards (the overview reminds you).
   More admins: `npm run db:grant-admin -- person@example.com` with `DATABASE_URL` pointing at
   the production database.
2. **Follow the checklist** on the studio overview (**Get your store ready**): name and logo,
   contact email, collections, products and photos, services, and a test purchase. It
   disappears once everything is done.
3. **Sample catalogue (optional).** Production starts empty. While it is, the checklist offers
   **Load sample catalogue**: three collections and a few products with artwork, to see the
   store filled. They have never been ordered, so you can delete them before launch.
   (`npm run db:seed` does the same for development databases; it refuses production.)
4. **Make a test purchase** in Stripe test mode, then ship and refund it from **Orders** to see
   every email the customer receives.
5. **Email.** Until you verify a domain in Resend, the Resend sandbox sender can only email your
   own Resend account address. Verify your domain in Resend and set `RESEND_FROM_EMAIL` to an
   address on it, e.g. `Your Store <hello@yourdomain.com>`, then redeploy.

## Custom domain

vibe-deploy **uses** a verified custom domain automatically — for `NEXT_PUBLIC_APP_URL` (links in
emails, canonical URLs) and the Stripe webhook — but it does not **add** one to Vercel. The
template's script does that:

1. Create a Vercel access token at <https://vercel.com/account/tokens>. If the project belongs
   to a team, also note the team id (Team settings → General).
2. Add the domain:

   ```bash
   # macOS / Linux
   VERCEL_TOKEN=... npm run domain:add -- shop.example.com
   # Windows PowerShell
   $env:VERCEL_TOKEN="..."; npm run domain:add -- shop.example.com
   ```

   Options: `--www` (for an apex domain like `example.com`: also add `www.example.com`,
   redirecting to it), `--wait` (keep checking for up to 30 minutes), `--check` (check a domain
   already added), `--project <name>` (if it differs from `projectName`). Set `VERCEL_TEAM_ID`
   for team projects.
3. **Create the DNS records it prints** at your domain registrar:

   | Domain | Record |
   | --- | --- |
   | Apex (`example.com`) | `A` record, name `@`, value `76.76.21.21` |
   | Subdomain (`shop.example.com`) | `CNAME` record, name `shop`, value `cname.vercel-dns.com` |

   If the domain is in use on another Vercel account, Vercel asks for a `TXT` record as well;
   the script prints it.
4. When the script reports the domain live, **run `vibe-deploy deploy` again.** It picks the
   verified domain, sets `NEXT_PUBLIC_APP_URL=https://your-domain` and points the Stripe webhook
   at it.
5. **Google sign-in** (if used): add `https://your-domain/api/auth/callback/google` to the OAuth
   client's authorised redirect URIs in Google Cloud.
6. **Email:** verify the domain in Resend and use a sender on it (see above).

Vercel issues the HTTPS certificate automatically. You can also add the domain in the Vercel
dashboard (Project → Settings → Domains); steps 3–6 are the same.

## Taking real payments

The config starts in Stripe **test** mode: use card `4242 4242 4242 4242`, any future date, any
CVC. To go live:

1. Activate your Stripe account (business details, bank account).
2. In `vibe.config.ts` set `payments.stripe.environment: 'live'`, connect your live keys with
   vibe-deploy, and deploy. A live webhook endpoint is created for the live keys.
3. Place a real order for a small amount and cancel it from **Orders** (before marking it
   shipped) to check the whole path, including the refund.

## Deploy by hand

1. Create a Neon project; copy the pooled and direct connection strings.
2. Import the repository in Vercel. Add the variables from [`.env.example`](.env.example) for
   Production (at least `DATABASE_URL`, `AUTH_SECRET`, `OWNER_EMAIL`, the three Stripe values,
   the R2 values, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `NEXT_PUBLIC_APP_URL`).
3. Run the migrations from your machine: `DATABASE_URL=<direct url> npm run db:migrate`.
4. In Stripe → Developers → Webhooks, add `https://<your-domain>/api/webhooks/stripe` with the
   events `payment_intent.succeeded` and `charge.refunded`; copy its signing secret into
   `STRIPE_WEBHOOK_SECRET`.
5. In Cloudflare R2, create a private bucket and an API token with read/write access to it.
6. Deploy. Add your domain in Vercel → Domains and set `NEXT_PUBLIC_APP_URL` to it.

`npm run env:check -- --production --file <path>` checks a set of variables before you paste
them in. Hosting somewhere other than Vercel (a Node server behind nginx, say): run
`npm run build && npm start` behind HTTPS, and set `TRUST_PROXY` to the number of proxies in
front of the app, so per-IP rate limits see the real client address.

## Updating, backups and costs

- **Updating:** run `vibe-deploy deploy`. Pushing to `main` also deploys on Vercel, but does not
  run migrations: when an update includes a new migration (`app/db/migrations`), deploy it with
  vibe-deploy. Schema changes: edit `app/db/schema.ts`, `npm run db:generate`, commit the new
  migration; vibe-deploy applies it and refuses destructive ones without confirmation.
- **Backups:** Neon keeps point-in-time history (length depends on plan); create a branch before
  risky changes. Orders are never deleted by the app.
- **Costs** (small store, at the time of writing): Vercel Hobby, Neon Free, R2 (10 GB free),
  Resend (3,000 emails/month free) — $0 to start. Stripe charges per transaction. Vercel's
  Hobby plan is for non-commercial use; a store selling for profit needs Vercel Pro.
