'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Minus, Plus } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/app/components/ui/button';
import { formatPrice } from '@/app/lib/format';
import type { StoreSettings, TextItem } from '@/app/lib/settings';
import {
  FONTS,
  THEME_IDS,
  THEMES,
  themeVariables,
  type FontId,
  type ThemeId,
} from '@/app/lib/themes';
import { call, fieldErrors, fromCents, json, toCents } from './api';

const inputClass =
  'mt-1 block h-10 w-full rounded-md border border-input bg-background px-3 text-body-sm';
const areaClass =
  'mt-1 block w-full rounded-md border border-input bg-background px-3 py-2 text-body-sm';

type Errors = Record<string, string>;

function Text({
  label,
  path,
  value,
  onChange,
  errors,
  max,
  hint,
  rows,
  type = 'text',
}: {
  label: string;
  path: string;
  value: string;
  onChange: (value: string) => void;
  errors: Errors;
  max: number;
  hint?: string;
  rows?: number;
  type?: string;
}) {
  const error = errors[path];
  return (
    <label className="block text-body-sm">
      <span className="font-medium">{label}</span>
      {rows ? (
        <textarea
          className={areaClass}
          rows={rows}
          value={value}
          maxLength={max}
          aria-invalid={error ? true : undefined}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <input
          className={inputClass}
          type={type}
          value={value}
          maxLength={max}
          aria-invalid={error ? true : undefined}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
      {error ? (
        <span className="text-caption text-destructive">{error}</span>
      ) : hint ? (
        <span className="text-caption text-muted-foreground">{hint}</span>
      ) : null}
    </label>
  );
}

/** A short list of title + text pairs (highlights, steps, promises). */
function Items({
  label,
  path,
  items,
  max,
  onChange,
  errors,
}: {
  label: string;
  path: string;
  items: TextItem[];
  max: number;
  onChange: (items: TextItem[]) => void;
  errors: Errors;
}) {
  const update = (index: number, patch: Partial<TextItem>) =>
    onChange(items.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  return (
    <fieldset className="space-y-3">
      <legend className="text-body-sm font-medium">
        {label} <span className="font-normal text-muted-foreground">(up to {max})</span>
      </legend>
      {items.map((item, index) => (
        <div key={index} className="grid gap-3 sm:grid-cols-[1fr_2fr_auto] sm:items-start">
          <Text
            label="Title"
            path={`${path}.${index}.title`}
            value={item.title}
            max={60}
            errors={errors}
            onChange={(title) => update(index, { title })}
          />
          <Text
            label="Text"
            path={`${path}.${index}.text`}
            value={item.text}
            max={240}
            errors={errors}
            onChange={(text) => update(index, { text })}
          />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="sm:mt-6"
            aria-label={`Remove ${item.title || 'item'}`}
            onClick={() => onChange(items.filter((_, i) => i !== index))}
          >
            <Minus />
          </Button>
        </div>
      ))}
      {errors[path] ? <p className="text-caption text-destructive">{errors[path]}</p> : null}
      {items.length < max ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onChange([...items, { title: '', text: '' }])}
        >
          <Plus /> Add
        </Button>
      ) : null}
    </fieldset>
  );
}

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-md border border-border bg-background p-5">
      <h2 className="font-serif text-h4">{title}</h2>
      {description ? (
        <p className="mt-1 max-w-measure text-body-sm text-muted-foreground">{description}</p>
      ) : null}
      <div className="mt-5 space-y-4">{children}</div>
    </section>
  );
}

/** A small rendering of the chosen theme, so a change can be judged before it is saved. */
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
        <span className="font-serif text-body uppercase tracking-[0.3em]">{settings.name}</span>
        <span className="text-caption text-muted-foreground">Shop · About</span>
      </div>
      <div className="space-y-3 px-4 py-6">
        <p className="eyebrow">{settings.hero.eyebrow}</p>
        <p className="font-serif text-h3 font-light">{settings.hero.title}</p>
        <div className="flex flex-wrap gap-2">
          <span className="inline-flex h-9 items-center rounded-md bg-foreground px-4 text-caption uppercase text-background">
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

export function SettingsEditor({ initial }: { initial: StoreSettings }) {
  const router = useRouter();
  const [settings, setSettings] = useState(initial);
  const [flatRate, setFlatRate] = useState(fromCents(initial.shipping.flatRateCents));
  const [freeFrom, setFreeFrom] = useState(
    initial.shipping.freeFromCents === null ? '' : fromCents(initial.shipping.freeFromCents)
  );
  const [lowStock, setLowStock] = useState(String(initial.inventory.lowStockThreshold));
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);

  const set = <K extends keyof StoreSettings>(key: K, value: StoreSettings[K]) =>
    setSettings((current) => ({ ...current, [key]: value }));
  const patch = <K extends 'seo' | 'hero' | 'story' | 'quote' | 'about' | 'policies' | 'theme'>(
    key: K,
    value: Partial<StoreSettings[K]>
  ) => setSettings((current) => ({ ...current, [key]: { ...current[key], ...value } }));

  /** After a failed save, take the keyboard (and the eye) to the first field that needs attention. */
  const focusFirstError = () =>
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>('form [aria-invalid="true"]')?.focus()
    );

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const flatRateCents = toCents(flatRate);
    const freeFromCents = freeFrom.trim() === '' ? null : toCents(freeFrom);
    const local: Errors = {};
    if (flatRateCents === null) local['shipping.flatRateCents'] = 'An amount, like 8.00';
    if (freeFrom.trim() !== '' && freeFromCents === null) {
      local['shipping.freeFromCents'] = 'An amount, or empty for never';
    }
    const lowStockThreshold = /^d{1,4}$/.test(lowStock.trim()) ? Number(lowStock.trim()) : null;
    if (lowStockThreshold === null || lowStockThreshold > 1000) {
      local['inventory.lowStockThreshold'] = 'A whole number from 0 to 1000';
    }
    if (Object.keys(local).length) {
      setErrors(local);
      focusFirstError();
      return;
    }
    setBusy(true);
    setErrors({});
    try {
      const body: StoreSettings = {
        ...settings,
        shipping: { flatRateCents: flatRateCents ?? 0, freeFromCents },
        inventory: { lowStockThreshold: lowStockThreshold ?? 0 },
      };
      await call('/api/admin/settings', json('PUT', body));
      toast.success('Settings saved');
      router.refresh();
    } catch (error) {
      const fields = fieldErrors(error);
      setErrors(fields);
      focusFirstError();
      toast.error(
        Object.keys(fields).length > 1 || !fields._
          ? 'Some fields need attention'
          : (fields._ ?? 'Could not save')
      );
    } finally {
      setBusy(false);
    }
  };

  const { hero, story, quote, about, policies, seo, theme } = settings;

  return (
    <form onSubmit={save} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="space-y-6">
        <Section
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
              hint="Shown on the contact page; empty hides it"
              onChange={(v) => set('contactEmail', v)}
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
                    {(['background', 'foreground', 'surface-muted', 'gold'] as const).map(
                      (token) => (
                        <span
                          key={token}
                          className="h-6 w-6 rounded-full border border-border"
                          style={{ background: `hsl(${preset.tokens[token]})` }}
                        />
                      )
                    )}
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
            <label className="block text-body-sm">
              <span className="font-medium">Accent colour</span>
              <span className="mt-1 flex items-center gap-2">
                <input
                  type="color"
                  className="h-10 w-12 cursor-pointer rounded-md border border-input bg-background"
                  value={theme.accent ?? '#9a7a4a'}
                  onChange={(event) => patch('theme', { accent: event.target.value })}
                  aria-label="Accent colour"
                />
                {theme.accent ? (
                  <Button
                    type="button"
                    variant="link"
                    onClick={() => patch('theme', { accent: null })}
                  >
                    Use the theme’s own
                  </Button>
                ) : (
                  <span className="text-caption text-muted-foreground">Theme default</span>
                )}
              </span>
              {errors['theme.accent'] ? (
                <span className="text-caption text-destructive">{errors['theme.accent']}</span>
              ) : null}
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
          title="Home page"
          description="The opening section. Buttons lead to the shop and the about page."
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Text
              label="Eyebrow"
              path="hero.eyebrow"
              value={hero.eyebrow}
              max={60}
              errors={errors}
              onChange={(v) => patch('hero', { eyebrow: v })}
            />
            <Text
              label="Headline"
              path="hero.title"
              value={hero.title}
              max={120}
              errors={errors}
              onChange={(v) => patch('hero', { title: v })}
            />
          </div>
          <Text
            label="Introduction"
            path="hero.subtitle"
            value={hero.subtitle}
            max={300}
            rows={3}
            errors={errors}
            onChange={(v) => patch('hero', { subtitle: v })}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Text
              label="Shop button"
              path="hero.primaryCta"
              value={hero.primaryCta}
              max={40}
              errors={errors}
              onChange={(v) => patch('hero', { primaryCta: v })}
            />
            <Text
              label="About link"
              path="hero.secondaryCta"
              value={hero.secondaryCta}
              max={40}
              errors={errors}
              hint="Empty hides it"
              onChange={(v) => patch('hero', { secondaryCta: v })}
            />
          </div>
          <Items
            label="Highlights"
            path="hero.highlights"
            items={hero.highlights}
            max={3}
            errors={errors}
            onChange={(items) => patch('hero', { highlights: items })}
          />
        </Section>

        <Section
          title="How we work"
          description="Numbered steps on the home and about pages. No steps hides the section."
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Text
              label="Eyebrow"
              path="story.eyebrow"
              value={story.eyebrow}
              max={60}
              errors={errors}
              onChange={(v) => patch('story', { eyebrow: v })}
            />
            <Text
              label="Heading"
              path="story.title"
              value={story.title}
              max={120}
              errors={errors}
              onChange={(v) => patch('story', { title: v })}
            />
          </div>
          <Items
            label="Steps"
            path="story.steps"
            items={story.steps}
            max={4}
            errors={errors}
            onChange={(items) => patch('story', { steps: items })}
          />
        </Section>

        <Section
          title="Quote and promises"
          description="A pull quote between product sections and up to three promises above the footer. Empty hides them."
        >
          <Text
            label="Quote"
            path="quote.text"
            value={quote.text}
            max={240}
            rows={2}
            errors={errors}
            onChange={(v) => patch('quote', { text: v })}
          />
          <Text
            label="Attribution"
            path="quote.attribution"
            value={quote.attribution}
            max={80}
            errors={errors}
            onChange={(v) => patch('quote', { attribution: v })}
          />
          <Items
            label="Promises"
            path="promises"
            items={settings.promises}
            max={3}
            errors={errors}
            onChange={(items) => set('promises', items)}
          />
        </Section>

        <Section title="About page">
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
          title="Shipping and policies"
          description="Shipping is charged on the order subtotal after any discount."
        >
          <div className="grid gap-4 sm:grid-cols-2">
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
          </div>
          <Text
            label="Shipping and returns"
            path="policies.shipping"
            value={policies.shipping}
            max={1000}
            rows={4}
            errors={errors}
            hint="On product pages and the contact page"
            onChange={(v) => patch('policies', { shipping: v })}
          />
          <Text
            label="Care"
            path="policies.care"
            value={policies.care}
            max={1000}
            rows={3}
            errors={errors}
            hint="On product pages; empty hides it"
            onChange={(v) => patch('policies', { care: v })}
          />
        </Section>

        <Section
          title="Inventory"
          description="When stock runs low, product pages say how many are left and the studio flags the variant."
        >
          <div className="grid gap-4 sm:grid-cols-2">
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
          title="Search engines"
          description="Empty fields use the store name, tagline and introduction."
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
        <Button type="submit" size="lg" full disabled={busy}>
          {busy ? 'Saving…' : 'Save settings'}
        </Button>
        <p className="text-caption text-muted-foreground">
          Changes go live for every visitor as soon as they are saved.
        </p>
      </aside>
    </form>
  );
}
