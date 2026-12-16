# Customization guide

Most of a store is changed in the studio, with no code: **/admin → Settings**. This guide covers
what each setting does, and how to go further in code — a new theme preset, a new font, a new
setting.

## In the studio (no code)

| Section | Controls |
| --- | --- |
| **Store** | Store name (wordmark, titles, emails), tagline, contact email (contact page, and where new-order emails go — switch them off with "Email me about every paid order"), announcement bar (empty hides it), footer note |
| **Brand** | Logo (replaces the typeset name in the header and footer), browser icon, and the default share image for social media |
| **Theme** | One of five presets; optional background, button and accent colours; corner style; heading and body fonts. Colours that would make text hard to read are refused |
| **Home page** | The home page's sections, top to bottom: show or hide each, reorder them, and edit what each shows (see below) |
| **About page** | Title, introduction, story (blank line = new paragraph) |
| **Policies** | Short shipping/returns and care notes on product pages, and full Shipping, Returns, Privacy and Terms pages at `/policies/…` (a page with no text is not published; the footer links the rest) |
| **Shipping and stock** | Flat shipping rate, free-shipping threshold, and the low-stock level: product pages say "Only N left" at or below it, and the studio flags the variant (0 turns it off) |
| **Social** | Instagram, Facebook, TikTok, Pinterest and YouTube profiles, linked from the footer |
| **Search engines** | Title and description for search results and link previews. Products and collections have their own search-engine fields in their editors |

**Preview on the store** shows your unsaved changes on the real storefront, at desktop or phone
width, in your browser only (Next.js draft mode, switched on by an administrator-only route).
**Save settings** publishes them to every visitor at once (the settings cache is cleared on
save). Products, collections and discount codes have their own studio pages.

### Home page sections

A fixed set of sections — not a page builder. Each appears once; tick it to show it and use the
arrows to move it.

| Section | What it shows |
| --- | --- |
| **Opening banner** | Eyebrow, headline, introduction, a main button and a second link (each to a page on the site or an `https://` address), up to 3 highlights, and an optional photograph |
| **Featured products** | Up to 8 products you choose, in your order; none chosen shows products marked "featured", else the newest |
| **Collections** | Up to 6 collections you choose; none chosen shows every collection with something on sale |
| **How we work** | Up to 4 numbered steps (also on the about page) |
| **Quote** | A pull quote and attribution |
| **Latest products** | The newest products on sale (2–24), skipping any already featured above |
| **Image and text** | A photograph beside a heading, text and link; photograph on the left or right |
| **Testimonials** | Up to 6 short customer quotes with a name and detail |
| **Promises** | Up to 3 promises |
| **Newsletter sign-up** | A larger sign-up band; the footer form can be kept on every page or switched off |

Images uploaded in Settings are checked and re-encoded by the server like product photos, and
stored in the same private storage (R2, or `LOCAL_MEDIA_DIR` in development).

## Products in bulk: CSV export and import

**Products → Export CSV** downloads every product, one row per variant. **Import CSV** reads a
file in the same format, shows what would change, and saves nothing until you confirm. Use it to
load a catalogue, or to edit many prices, names or stock levels in a spreadsheet.

| Column | Meaning |
| --- | --- |
| `handle` | The product's URL name (`/products/<handle>`). Rows with the same handle are one product. Required |
| `name`, `description`, `seo_title`, `seo_description` | Product fields, read from the product's first row. `name` is required |
| `status` | `draft`, `active` or `archived`; new products default to `draft`. A published product cannot go back to draft |
| `collection` | A collection's handle or name. It must exist already |
| `featured` | `yes` or `no` |
| `option1_name`, `option2_name` | Up to two option names (e.g. Colour, Size) |
| `option1_value`, `option2_value`, `sku` | This row's variant. Existing variants are matched by SKU, else by their option values |
| `price` | The variant's price, e.g. `45.00`. Required |
| `stock` | The stock level to set. A change to an existing variant is recorded as a stock adjustment, like one made in Inventory |
| `variant_active` | `yes` or `no` |

Columns you leave out keep their current values. An import never deletes products or variants
(archive them, or make a variant inactive), and images are added in the product editor. Every
row is checked with the same rules as the product editor; if any row has a problem nothing is
imported, and each problem is listed with its line. A file can hold up to 2,000 rows and create
or change up to 100 products; split larger catalogues. Exported cells that a spreadsheet would
run as a formula are prefixed with `'`, which the import removes again.

## Customers, media and emails

- **Customers** lists every account with its orders, amount spent (orders kept, net of refunds)
  and last order. It is read-only: customers manage their own details from their account.
- **Media** shows every stored image and where it is used — products, collections, Settings —
  and deletes images nothing uses. **Remove unused images** clears those over a day old, left by
  uploads that were never saved.
- **Emails** to customers (order confirmation, shipping, tracking, cancellation, refunds,
  password reset, email confirmation, back-in-stock) are sent as plain text and simple HTML,
  from your store's name. With a contact email set, the store is emailed about every paid order.

### Theme presets

| Preset | Character |
| --- | --- |
| **Atelier** | Warm ivory and ink with a single bronze accent; editorial serif headings |
| **Minimal** | White, near-black and a cool slate accent; clean and product-first |
| **Sage** | Soft green-grey neutrals and a botanical accent; calm and natural |
| **Noir** | A dark storefront: charcoal, warm white and a gold accent |
| **Harbour** | Cool off-white, deep navy buttons and a coral accent; bright and friendly |

On top of a preset:

- **Background** re-derives the surfaces, borders and text from one colour (dark text on a light
  background, light text on a dark one). Mid-tones are refused: body text must reach 7:1.
- **Buttons** sets the solid button colour; its text switches between light and dark for
  contrast. A colour too close to the background (under 3:1) is refused.
- **Accent** replaces the preset's accent (badges, highlights, low-stock notes).
- **Corners**: the preset's own, square, softly rounded or rounded.

Fonts: **Cormorant Garamond** (serif), **Jost** (geometric sans) and **Inter** (neutral sans),
for headings and body independently.

## How theming works

- [`app/lib/themes.ts`](app/lib/themes.ts) defines each preset as a set of **colour tokens**
  (HSL triplets such as `38 44% 96%`) and a corner **radius**.
- [`app/layout.tsx`](app/layout.tsx) reads the saved settings and writes the theme's tokens
  (`themeTokens`: the preset, then the background, button, accent and corner overrides) and the
  fonts as CSS custom properties on `<html>`.
- [`tailwind.config.js`](tailwind.config.js) maps classes to the tokens:
  `bg-background`, `text-foreground`, `bg-surface-muted`, `border-border`, `bg-gold`,
  `rounded-md` (= `--radius`), `font-serif` (= heading font), `font-sans` (= body font).
- Components use **only** these semantic classes — never raw colours — so every page follows the
  theme. Keep it that way when you add components.

| Token | Used for |
| --- | --- |
| `background` / `foreground` | Page background and main text |
| `surface`, `surface-muted`, `surface-inverse` | Cards, quiet bands, the dark announcement/quote bands |
| `primary` (+ `-foreground`) | Solid buttons (the studio's button colour replaces it) |
| `secondary` / `muted` / `accent` (+ `-foreground`) | Chips, quiet fills, muted text |
| `gold` / `gold-foreground` | The accent colour (the studio's accent override replaces it) |
| `destructive`, `success` | Errors and confirmations |
| `border`, `input`, `ring` | Lines, form fields, focus |
| `radius` | Corner radius for buttons, fields and cards |

## Add a theme preset

1. In `app/lib/themes.ts`, copy an entry in `THEMES` under a new id (lowercase, e.g. `terracotta`),
   give it a `name`, a one-line `description`, `dark: true|false`, and set every token. The
   unit test `defines every token in every preset` fails if one is missing.
2. Check contrast: `foreground` on `background` should reach **7:1**, and `muted-foreground` on
   `background`, `primary-foreground` on `primary` and `gold-foreground` on `gold` **4.5:1**. The
   unit test `keeps every preset readable` checks the first three.
3. That's all: the preset appears in **Settings → Theme**. Run `npm test`.

Prompt for an AI coding agent:

> Read customization-guide.md. Add a theme preset `terracotta` to app/lib/themes.ts: dark brown
> text on a warm sand background, white cards, terracotta buttons, an olive accent, 0.5rem corners.
> Check the contrast of every text/background pair, and run `npm test`.

## Add a font

1. Put the font file (a variable-weight `.woff2`, Latin subset) and its licence in `app/fonts/`.
   [Fontsource](https://fontsource.org)'s `@fontsource-variable/*` npm packages carry both.
2. Load it in `app/layout.tsx` with `next/font/local`, with a `variable` such as `--font-lora`,
   and add the variable to the `<html>` `className`. Fonts are self-hosted so a build never
   depends on reaching Google Fonts.
3. Add it to `FONTS` in `app/lib/themes.ts`: `lora: { name: 'Lora (serif)', variable: '--font-lora' }`.

Each font adds to the page weight; keep the list short.

## Add a setting

Settings are one validated JSON document (`store_settings` table, one row):

1. Add the field to `StoreSettings` and `DEFAULT_SETTINGS` in
   [`app/lib/settings.ts`](app/lib/settings.ts), and validate it in `parseSettings` (unknown keys
   are refused, so the studio cannot store anything the code does not know).
2. Add an input to [`app/components/studio/SettingsEditor.tsx`](app/components/studio/SettingsEditor.tsx).
3. Read it: in pages with `await getStorefrontSettings()` (which shows the draft during a studio
   preview), in server logic that decides prices or sends email with `await getSettings()` (always
   the published settings), and in client components with `useSettings()`.

Stored documents saved by an older version are merged over the defaults (`withDefaults`), so a
new field has a value immediately and no migration is needed.

## Copy that is still in code

Interface wording that is not store-specific — button labels, form errors, account and checkout
copy, the empty-state messages — is in the components. Search for the text and edit it there.
Email wording is in [`app/lib/checkout/order-email.ts`](app/lib/checkout/order-email.ts) and
[`app/lib/auth/recovery.ts`](app/lib/auth/recovery.ts); the HTML layout is in
[`app/lib/email-html.ts`](app/lib/email-html.ts).
