# Contributing

Thanks for helping improve the template. Bug reports, fixes, documentation and new theme presets
are all welcome.

## Before you start

- **Bugs:** open an issue with the steps to reproduce, what you expected and what happened.
  Include the output of `npm run env:check` if it's a setup problem (it never prints values).
- **Security problems:** don't open a public issue; follow [SECURITY.md](SECURITY.md#reporting-a-problem).
- **Larger changes** (a new studio section, a schema change, a new service): open an issue first
  to agree on the approach. The template stays brand-neutral and runnable without code edits, so
  new store-specific behaviour belongs in Settings, not in code.

## Setting up

Follow [development-guide.md](development-guide.md#local-setup). Use a **development** Neon branch
and Stripe **test** keys; never point a local checkout or the test suites at a production
database.

## Making a change

1. Fork the repository and create a branch from `main`.
2. Keep to the rules in [AGENTS.md](AGENTS.md), which apply to people too:
   - prices, discounts and shipping are computed on the server only;
   - every studio API calls `requireAdminWrite()`, parses its body with an allow-list parser in
     `app/lib/studio/` and records the change in `admin_events` in the same `db.batch`;
   - visitor-facing text belongs in Settings; components use the theme's semantic tokens, never
     raw colours.
3. Schema changes: edit `app/db/schema.ts`, run `npm run db:generate`, review and commit the
   migration (see [development-guide.md](development-guide.md#changing-the-schema)). Migrations
   must be safe to apply to a live store: add columns as nullable or with defaults, and never
   drop data in the same release that stops using it.
4. Add or update tests: unit tests in `tests/unit` for pure logic, and a case in
   `tests/security` for anything that touches auth, money, stock or studio APIs.
5. Update the docs the change affects (README, the guides, `.env.example` for new variables,
   `vibe.config.ts` if a variable is required in production).

## Checks

All of these must pass before a pull request is merged:

```bash
npm run format:check
npm run lint
npm run typecheck
npm test
npm run db:verify          # against your development database
npm run test:security      # dev server running, development database
npm run build
```

The security suite creates and deletes its own data and refuses to run unless `APP_DB_ENV` is
`development`.

## Pull requests

- One topic per pull request, with a description of what changed, why, and how you tested it.
  Screenshots for visual changes (phone and desktop width).
- Never commit `.env.local`, keys, customer data or images you don't have the rights to.
- By contributing you agree that your contribution is licensed under the [MIT License](LICENSE).
