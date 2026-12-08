# Customization guide

Most of a store is changed in the studio, with no code: **/admin → Settings**. This guide covers
what each setting does, and how to go further in code — a new theme preset, a new font, a new
setting.

## In the studio (no code)

| Section | Controls |
| --- | --- |
| **Store** | Store name (wordmark, titles, emails), tagline, contact email (contact page), announcement bar (empty hides it), footer note |
| **Theme** | One of four presets, an optional accent colour, heading and body fonts — with a live preview |
| **Home page** | Hero eyebrow, headline, introduction, button labels, up to 3 highlights |
| **How we work** | Up to 4 numbered steps (home and about pages; none hides the section) |
| **Quote and promises** | Pull quote between product sections; up to 3 promises above the footer |
| **About page** | Title, introduction, story (blank line = new paragraph) |
| **Shipping and policies** | Flat shipping rate, free-shipping threshold, shipping/returns and care texts on product pages |
| **Inventory** | The low-stock level: product pages say "Only N left" at or below it, and the studio flags the variant (0 turns it off) |
| **Search engines** | Title and description for search results and link previews |

Changes go live for everyone as soon as they are saved (the settings cache is cleared on save).
Products, collections and discount codes have their own studio pages.

### Theme presets

| Preset | Character |
| --- | --- |
| **Atelier** | Warm ivory and ink with a single bronze accent; editorial serif headings |
| **Minimal** | White, near-black and a cool slate accent; clean and product-first |
| **Sage** | Soft green-grey neutrals and a botanical accent; calm and natural |
| **Noir** | A dark storefront: charcoal, warm white and a gold accent |

The **accent colour** replaces the preset's accent (buttons marked "accent", highlights). Text on
it switches between light and dark automatically. Pick a colour with enough contrast against
the preset's background; the preview shows the result.

Fonts: **Cormorant Garamond** (serif), **Jost** (geometric sans) and **Inter** (neutral sans),
for headings and body independently.

## How theming works

- [`app/lib/themes.ts`](app/lib/themes.ts) defines each preset as a set of **colour tokens**
  (HSL triplets such as `38 44% 96%`) and a corner **radius**.
- [`app/layout.tsx`](app/layout.tsx) reads the saved settings and writes the chosen preset's
  tokens, the accent override and the fonts as CSS custom properties on `<html>`.
- [`tailwind.config.js`](tailwind.config.js) maps classes to the tokens:
  `bg-background`, `text-foreground`, `bg-surface-muted`, `border-border`, `bg-gold`,
  `rounded-md` (= `--radius`), `font-serif` (= heading font), `font-sans` (= body font).
- Components use **only** these semantic classes — never raw colours — so every page follows the
  theme. Keep it that way when you add components.

| Token | Used for |
| --- | --- |
| `background` / `foreground` | Page background and main text |
| `surface`, `surface-muted`, `surface-inverse` | Cards, quiet bands, the dark announcement/quote bands |
| `primary` / `secondary` / `muted` / `accent` (+ `-foreground`) | Buttons, chips, muted text |
| `gold` / `gold-foreground` | The accent colour (the studio's accent override replaces it) |
| `destructive`, `success` | Errors and confirmations |
| `border`, `input`, `ring` | Lines, form fields, focus |
| `radius` | Corner radius for buttons, fields and cards |

## Add a theme preset

1. In `app/lib/themes.ts`, copy an entry in `THEMES` under a new id (lowercase, e.g. `harbour`),
   give it a `name`, a one-line `description`, `dark: true|false`, and set every token. The
   unit test `defines every token in every preset` fails if one is missing.
2. Check contrast: `foreground` on `background`, `muted-foreground` on `background` and
   `gold-foreground` on `gold` should all reach **4.5:1** (WebAIM's contrast checker works with
   the hex equivalents).
3. That's all: the preset appears in **Settings → Theme**. Run `npm test`.

Prompt for an AI coding agent:

> Read customization-guide.md. Add a theme preset `harbour` to app/lib/themes.ts: navy text on a
> sand background, white cards, a coral accent, 0.5rem corners. Check every text/background pair
> reaches 4.5:1 contrast, and run `npm test`.

## Add a font

1. Load it in `app/layout.tsx` with `next/font/google`, with a `variable` such as `--font-lora`,
   and add the variable to the `<html>` `className`.
2. Add it to `FONTS` in `app/lib/themes.ts`: `lora: { name: 'Lora (serif)', variable: '--font-lora' }`.

Each font adds to the page weight; keep the list short.

## Add a setting

Settings are one validated JSON document (`store_settings` table, one row):

1. Add the field to `StoreSettings` and `DEFAULT_SETTINGS` in
   [`app/lib/settings.ts`](app/lib/settings.ts), and validate it in `parseSettings` (unknown keys
   are refused, so the studio cannot store anything the code does not know).
2. Add an input to [`app/components/studio/SettingsEditor.tsx`](app/components/studio/SettingsEditor.tsx).
3. Read it: on the server with `await getSettings()`, in client components with `useSettings()`.

Stored documents saved by an older version are merged over the defaults (`withDefaults`), so a
new field has a value immediately and no migration is needed.

## Copy that is still in code

Interface wording that is not store-specific — button labels, form errors, account and checkout
copy, the empty-state messages — is in the components. Search for the text and edit it there.
Email wording is in [`app/lib/checkout/order-email.ts`](app/lib/checkout/order-email.ts) and
[`app/lib/auth/recovery.ts`](app/lib/auth/recovery.ts).
