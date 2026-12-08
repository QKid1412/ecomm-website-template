'use client';

import { useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Eye } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/app/components/ui/button';
import { formatPrice } from '@/app/lib/format';
import { SOCIAL_NETWORKS, type SocialNetwork, type StoreSettings } from '@/app/lib/settings';
import {
  FONTS,
  hslToHex,
  RADII,
  THEME_IDS,
  THEMES,
  themeTokens,
  themeVariables,
  type FontId,
  type RadiusId,
  type ThemeId,
} from '@/app/lib/themes';
import { call, fieldErrors, fromCents, json, toCents } from './api';
import {
  type Errors,
  ColourField,
  ImageField,
  Section,
  Text,
  Toggle,
  inputClass,
} from './settings/fields';
import { type Choices, HomeSections } from './settings/HomeSections';
import { PreviewDialog } from './settings/PreviewDialog';

const NAV = [
  ['store', 'Store'],
  ['brand', 'Brand'],
  ['theme', 'Theme'],
  ['home', 'Home page'],
  ['about', 'About'],
  ['policies', 'Policies'],
  ['shipping', 'Shipping'],
  ['social', 'Social'],
  ['seo', 'Search engines'],
] as const;

/** A small rendering of the chosen theme, so a change can be judged before it is previewed. */
function ThemePreview({ settings }: { settings: StoreSettings }) {
  return (
    <div
      style={themeVariables(settings.theme) as React.CSSProperties}
      className="overflow-hidden rounded-md border border-border bg-background font-sans text-foreground"
    >
      {settings.announcement ? (
        <p className="truncate bg-surface-inverse px-4 py-1.5 text-center text-caption text-background">
          {settings.announcement}
        </p>
      ) : null}
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        {settings.brand.logo ? (
          <Image
            src={settings.brand.logo}
            alt={settings.name}
            width={120}
            height={40}
            className="h-6 w-auto object-contain"
          />
        ) : (
          <span className="font-serif text-body uppercase tracking-[0.3em]">{settings.name}</span>
        )}
        <span className="text-caption text-muted-foreground">Shop · About</span>
      </div>
      <div className="space-y-3 px-4 py-6">
        <p className="eyebrow">{settings.hero.eyebrow}</p>
        <p className="font-serif text-h3 font-light">{settings.hero.title}</p>
        <div className="flex flex-wrap gap-2">
          <span className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-caption uppercase text-primary-foreground">
            {settings.hero.primaryCta}
          </span>
          <span className="inline-flex h-9 items-center rounded-md bg-gold px-4 text-caption uppercase text-gold-foreground">
            Accent
          </span>
        </div>
        <div className="grid grid-cols-3 gap-2 pt-2">
          {[0, 1, 2].map((index) => (
            <div key={index} className="rounded-md border border-border bg-surface p-2">
              <div className="aspect-square rounded-md bg-surface-muted" />
              <p className="mt-2 text-caption">Product</p>
              <p className="text-caption text-muted-foreground">{formatPrice(48)}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function SettingsEditor({ initial, choices }: { initial: StoreSettings; choices: Choices }) {
  const router = useRouter();
  const [settings, setSettings] = useState(initial);
  const [flatRate, setFlatRate] = useState(fromCents(initial.shipping.flatRateCents));
  const [freeFrom, setFreeFrom] = useState(
    initial.shipping.freeFromCents === null ? '' : fromCents(initial.shipping.freeFromCents)
  );
  const [lowStock, setLowStock] = useState(String(initial.inventory.lowStockThreshold));
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState<'save' | 'preview' | null>(null);
  const [preview, setPreview] = useState({ open: false, version: 0 });

  const update = (change: (current: StoreSettings) => StoreSettings) => setSettings(change);
  const set = <K extends keyof StoreSettings>(key: K, value: StoreSettings[K]) =>
    setSettings((current) => ({ ...current, [key]: value }));
  const patch = <
    K extends 'brand' | 'seo' | 'about' | 'policies' | 'theme' | 'social' | 'newsletter',
  >(
    key: K,
    value: Partial<StoreSettings[K]>
  ) => setSettings((current) => ({ ...current, [key]: { ...current[key], ...value } }));

  /** After a failed save, take the keyboard (and the eye) to the first field that needs attention. */
  const focusFirstError = () =>
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>('form [aria-invalid="true"]')?.focus()
    );

  /** The whole document with the money and number fields read from their inputs, or local errors. */
  const assemble = (): { body: StoreSettings } | { errors: Errors } => {
    const flatRateCents = toCents(flatRate);
    const freeFromCents = freeFrom.trim() === '' ? null : toCents(freeFrom);
    const local: Errors = {};
    if (flatRateCents === null) local['shipping.flatRateCents'] = 'An amount, like 8.00';
    if (freeFrom.trim() !== '' && freeFromCents === null) {
      local['shipping.freeFromCents'] = 'An amount, or empty for never';
    }
    const lowStockThreshold = /^\d{1,4}$/.test(lowStock.trim()) ? Number(lowStock.trim()) : null;
    if (lowStockThreshold === null || lowStockThreshold > 1000) {
      local['inventory.lowStockThreshold'] = 'A whole number from 0 to 1000';
    }
    if (Object.keys(local).length) return { errors: local };
    return {
      body: {
        ...settings,
        shipping: { flatRateCents: flatRateCents ?? 0, freeFromCents },
        inventory: { lowStockThreshold: lowStockThreshold ?? 0 },
      },
    };
  };

  const fail = (error: unknown, action: string) => {
    const fields = fieldErrors(error);
    setErrors(fields);
    focusFirstError();
    toast.error(
      Object.keys(fields).length > 1 || !fields._
        ? 'Some fields need attention'
        : (fields._ ?? `Could not ${action}`)
    );
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const assembled = assemble();
    if ('errors' in assembled) {
      setErrors(assembled.errors);
      focusFirstError();
      return;
    }
    setBusy('save');
    setErrors({});
    try {
      await call('/api/admin/settings', json('PUT', assembled.body));
      toast.success('Settings saved');
      router.refresh();
    } catch (error) {
      fail(error, 'save');
    } finally {
      setBusy(null);
    }
  };

  const openPreview = async () => {
    if (busy) return;
    const assembled = assemble();
    if ('errors' in assembled) {
      setErrors(assembled.errors);
      focusFirstError();
      return;
    }
    setBusy('preview');
    setErrors({});
    try {
      await call('/api/admin/settings/draft', json('PUT', assembled.body));
      setPreview((current) => ({ open: true, version: current.version + 1 }));
    } catch (error) {
      fail(error, 'preview');
    } finally {
      setBusy(null);
    }
  };

  const { brand, about, policies, seo, theme } = settings;
  const presetTokens = themeTokens({
    ...theme,
    accent: null,
    primary: null,
    background: null,
  }).tokens;

  return (
    <form
      onSubmit={save}
      className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]"
    >
      <div className="space-y-6">
        <nav aria-label="Settings sections" className="flex flex-wrap gap-x-4 gap-y-2 text-caption">
          {NAV.map(([id, label]) => (
            <a key={id} href={`#settings-${id}`} className="link-underline text-muted-foreground">
              {label}
            </a>
          ))}
        </nav>

        <Section
          id="settings-store"
          title="Store"
          description="Your store's name and the lines that appear on every page."
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Text
              label="Store name"
              path="name"
              value={settings.name}
              max={60}
              errors={errors}
              onChange={(v) => set('name', v)}
            />
            <Text
              label="Tagline"
              path="tagline"
              value={settings.tagline}
              max={120}
              errors={errors}
              onChange={(v) => set('tagline', v)}
            />
            <Text
              label="Contact email"
              path="contactEmail"
              type="email"
              value={settings.contactEmail}
              max={254}
              errors={errors}
              hint="Shown on the contact page, and where new-order emails go; empty hides it"
              onChange={(v) => set('contactEmail', v)}
            />
            <Toggle
              label="Email me about every paid order"
              checked={settings.notifications.newOrders}
              hint={
                settings.contactEmail
                  ? `Sent to ${settings.contactEmail}`
                  : 'Add a contact email above to receive them'
              }
              onChange={(newOrders) => set('notifications', { newOrders })}
            />
            <Text
              label="Announcement"
              path="announcement"
              value={settings.announcement}
              max={140}
              errors={errors}
              hint="The strip above the header; empty hides it"
              onChange={(v) => set('announcement', v)}
            />
          </div>
          <Text
            label="Footer note"
            path="footerNote"
            value={settings.footerNote}
            max={200}
            errors={errors}
            onChange={(v) => set('footerNote', v)}
          />
        </Section>

        <Section
          id="settings-brand"
          title="Brand"
          description="Images that carry your brand. Uploads are re-encoded and stored privately; each needs a save to take effect."
        >
          <div className="grid gap-6 sm:grid-cols-3">
            <ImageField
              label="Logo"
              path="brand.logo"
              value={brand.logo}
              aspect="aspect-[3/1]"
              errors={errors}
              hint="Replaces the typeset name in the header and footer. A wide PNG or WebP with a transparent background works best."
              onChange={(logo) => patch('brand', { logo })}
            />
            <ImageField
              label="Browser icon"
              path="brand.favicon"
              value={brand.favicon}
              aspect="aspect-square"
              errors={errors}
              hint="Square, at least 48 × 48 pixels"
              onChange={(favicon) => patch('brand', { favicon })}
            />
            <ImageField
              label="Share image"
              path="brand.shareImage"
              value={brand.shareImage}
              aspect="aspect-[1200/630]"
              errors={errors}
              hint="Shown when a page is shared on social media; 1200 × 630 pixels is ideal"
              onChange={(shareImage) => patch('brand', { shareImage })}
            />
          </div>
        </Section>

        <Section
          id="settings-theme"
          title="Theme"
          description="Colours, corners and fonts for the whole shop. Product photographs are never tinted."
        >
          <div className="grid gap-3 sm:grid-cols-2">
            {THEME_IDS.map((id: ThemeId) => {
              const preset = THEMES[id];
              const selected = theme.preset === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => patch('theme', { preset: id })}
                  className={`rounded-md border p-3 text-left transition-colors ${
                    selected
                      ? 'border-foreground ring-1 ring-foreground'
                      : 'border-border hover:border-foreground/40'
                  }`}
                >
                  <span className="flex gap-1" aria-hidden="true">
                    {(['background', 'primary', 'surface-muted', 'gold'] as const).map((token) => (
                      <span
                        key={token}
                        className="h-6 w-6 rounded-full border border-border"
                        style={{ background: `hsl(${preset.tokens[token]})` }}
                      />
                    ))}
                  </span>
                  <span className="mt-2 block text-body-sm font-medium">{preset.name}</span>
                  <span className="block text-caption text-muted-foreground">
                    {preset.description}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <ColourField
              label="Background"
              path="theme.background"
              value={theme.background}
              fallback={hslToHex(presetTokens.background)}
              errors={errors}
              hint="Surfaces, borders and text follow from it"
              onChange={(background) => patch('theme', { background })}
            />
            <ColourField
              label="Buttons"
              path="theme.primary"
              value={theme.primary}
              fallback={hslToHex(presetTokens.primary)}
              errors={errors}
              onChange={(primary) => patch('theme', { primary })}
            />
            <ColourField
              label="Accent"
              path="theme.accent"
              value={theme.accent}
              fallback={hslToHex(presetTokens.gold)}
              errors={errors}
              hint="Highlights, badges and low-stock notes"
              onChange={(accent) => patch('theme', { accent })}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block text-body-sm">
              <span className="font-medium">Corners</span>
              <select
                className={inputClass}
                value={theme.radius}
                onChange={(event) => patch('theme', { radius: event.target.value as RadiusId })}
              >
                {(Object.keys(RADII) as RadiusId[]).map((radius) => (
                  <option key={radius} value={radius}>
                    {RADII[radius].name}
                  </option>
                ))}
              </select>
            </label>
            {(['displayFont', 'bodyFont'] as const).map((key) => (
              <label key={key} className="block text-body-sm">
                <span className="font-medium">
                  {key === 'displayFont' ? 'Heading font' : 'Body font'}
                </span>
                <select
                  className={inputClass}
                  value={theme[key]}
                  onChange={(event) => patch('theme', { [key]: event.target.value as FontId })}
                >
                  {(Object.keys(FONTS) as FontId[]).map((font) => (
                    <option key={font} value={font}>
                      {FONTS[font].name}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        </Section>

        <Section
          id="settings-home"
          title="Home page"
          description="The sections of the home page, top to bottom. Tick to show, use the arrows to reorder, and open one to edit it."
        >
          <HomeSections settings={settings} update={update} errors={errors} choices={choices} />
        </Section>

        <Section id="settings-about" title="About page">
          <Text
            label="Title"
            path="about.title"
            value={about.title}
            max={80}
            errors={errors}
            onChange={(v) => patch('about', { title: v })}
          />
          <Text
            label="Introduction"
            path="about.intro"
            value={about.intro}
            max={300}
            rows={2}
            errors={errors}
            onChange={(v) => patch('about', { intro: v })}
          />
          <Text
            label="Story"
            path="about.body"
            value={about.body}
            max={5000}
            rows={8}
            errors={errors}
            hint="Separate paragraphs with a blank line"
            onChange={(v) => patch('about', { body: v })}
          />
        </Section>

        <Section
          id="settings-policies"
          title="Policies"
          description="Short notes shown on product pages, and full policy pages linked from the footer. An empty page is not published."
        >
          <Text
            label="Shipping and returns, in short"
            path="policies.shipping"
            value={policies.shipping}
            max={1000}
            rows={3}
            errors={errors}
            hint="On product pages and the contact page"
            onChange={(v) => patch('policies', { shipping: v })}
          />
          <Text
            label="Care"
            path="policies.care"
            value={policies.care}
            max={1000}
            rows={2}
            errors={errors}
            hint="On product pages; empty hides it"
            onChange={(v) => patch('policies', { care: v })}
          />
          {(
            [
              ['shippingPage', 'Shipping page', '/policies/shipping'],
              ['returns', 'Returns and refunds page', '/policies/returns'],
              ['privacy', 'Privacy policy page', '/policies/privacy'],
              ['terms', 'Terms of service page', '/policies/terms'],
            ] as const
          ).map(([key, label, path]) => (
            <Text
              key={key}
              label={label}
              path={`policies.${key}`}
              value={policies[key]}
              max={20000}
              rows={5}
              errors={errors}
              hint={`At ${path}. Separate paragraphs with a blank line. Have legal texts checked for your country.`}
              onChange={(v) => patch('policies', { [key]: v })}
            />
          ))}
        </Section>

        <Section
          id="settings-shipping"
          title="Shipping and stock"
          description="Shipping is charged on the order subtotal after any discount. When stock runs low, product pages say how many are left."
        >
          <div className="grid gap-4 sm:grid-cols-3">
            <Text
              label="Flat shipping rate"
              path="shipping.flatRateCents"
              value={flatRate}
              max={12}
              errors={errors}
              hint="0 for always free"
              onChange={setFlatRate}
            />
            <Text
              label="Free shipping from"
              path="shipping.freeFromCents"
              value={freeFrom}
              max={12}
              errors={errors}
              hint="Order subtotal; empty for never"
              onChange={setFreeFrom}
            />
            <Text
              label="Low stock at"
              path="inventory.lowStockThreshold"
              value={lowStock}
              max={4}
              errors={errors}
              hint="Units left, or fewer; 0 turns the warning off"
              onChange={setLowStock}
            />
          </div>
        </Section>

        <Section
          id="settings-social"
          title="Social"
          description="Profiles linked from the footer. Empty hides each."
        >
          <div className="grid gap-4 sm:grid-cols-2">
            {(Object.keys(SOCIAL_NETWORKS) as SocialNetwork[]).map((network) => (
              <Text
                key={network}
                label={SOCIAL_NETWORKS[network]}
                path={`social.${network}`}
                type="url"
                value={settings.social[network]}
                max={300}
                placeholder="https://"
                errors={errors}
                onChange={(v) => patch('social', { [network]: v })}
              />
            ))}
          </div>
        </Section>

        <Section
          id="settings-seo"
          title="Search engines"
          description="Empty fields use the store name, tagline and introduction. Products and collections have their own fields in their editors."
        >
          <Text
            label="Title"
            path="seo.title"
            value={seo.title}
            max={70}
            errors={errors}
            onChange={(v) => patch('seo', { title: v })}
          />
          <Text
            label="Description"
            path="seo.description"
            value={seo.description}
            max={160}
            rows={2}
            errors={errors}
            onChange={(v) => patch('seo', { description: v })}
          />
        </Section>
      </div>

      <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
        <ThemePreview settings={settings} />
        {errors._ ? <p className="text-caption text-destructive">{errors._}</p> : null}
        <Button
          type="button"
          variant="outline"
          size="lg"
          full
          disabled={busy !== null}
          onClick={openPreview}
        >
          <Eye /> {busy === 'preview' ? 'Preparing…' : 'Preview on the store'}
        </Button>
        <Button type="submit" size="lg" full disabled={busy !== null}>
          {busy === 'save' ? 'Saving…' : 'Save settings'}
        </Button>
        <p className="text-caption text-muted-foreground">
          Preview shows your changes on the real store, to you only. Saving publishes them to every
          visitor.
        </p>
      </aside>

      <PreviewDialog
        open={preview.open}
        version={preview.version}
        onClose={() => setPreview((current) => ({ ...current, open: false }))}
      />
    </form>
  );
}
