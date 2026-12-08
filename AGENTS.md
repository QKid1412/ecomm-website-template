# Notes for coding agents

- **A new theme, font or setting:** read [customization-guide.md](customization-guide.md). A theme
  preset is an entry in `app/lib/themes.ts`; components use semantic Tailwind tokens only
  (`bg-background`, `text-foreground`, `bg-gold`, `rounded-md` …), never raw colours.
- **Architecture, checkout flow, tests, schema changes:** [development-guide.md](development-guide.md).
- **Deploying and custom domains:** [deployment-guide.md](deployment-guide.md).
- **What the studio does, for owners:** [admin-guide.md](admin-guide.md); common problems:
  [troubleshooting.md](troubleshooting.md).

Rules that always apply:

- Prices, discounts and shipping are computed on the server only (`app/lib/checkout/`). Never
  accept an amount from the browser.
- Every studio API calls `requireAdminWrite()`, parses its body with an allow-list parser in
  `app/lib/studio/` and records the change in `admin_events` in the same `db.batch`.
- Visitor-facing store text belongs in Settings (`app/lib/settings.ts`), not hard-coded copy.
- Keep pure modules pure (`app/lib/settings.ts`, `themes.ts`, `checkout/discounts.ts`,
  `checkout/payment.ts`, `studio/*-input.ts`) and covered by `tests/unit`.
- Before finishing: `npm run typecheck && npm run lint && npm test`.
- Never commit `.env.local` or any real key, and never run `test:security` or
  `db:seed-test-users` against a production database.
