'use client';

import { useState } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, Minus, Plus } from 'lucide-react';

import { Button } from '@/app/components/ui/button';
import {
  HOME_SECTIONS,
  type HomeSectionType,
  type StoreSettings,
  type Testimonial,
} from '@/app/lib/settings';
import { cn } from '@/app/lib/utils';
import { type Errors, ImageField, Items, Picker, Text, Toggle, inputClass } from './fields';

export interface Choices {
  products: { id: string; name: string; note?: string }[];
  categories: { id: string; name: string; note?: string }[];
}

type Update = (change: (settings: StoreSettings) => StoreSettings) => void;

/** One line in the list: what the section shows, so a collapsed list still reads as the page. */
function summary(type: HomeSectionType, settings: StoreSettings): string {
  const { home } = settings;
  switch (type) {
    case 'hero':
      return settings.hero.title;
    case 'featured':
      return home.featured.productIds.length
        ? `${home.featured.productIds.length} chosen products`
        : 'Products marked “featured”, else the newest';
    case 'collections':
      return home.collections.categoryIds.length
        ? `${home.collections.categoryIds.length} chosen collections`
        : 'Every collection with something on sale';
    case 'products':
      return `The ${home.products.count} newest products`;
    case 'story':
      return settings.story.steps.length ? settings.story.title : 'No steps: hidden';
    case 'quote':
      return settings.quote.text || 'No quote: hidden';
    case 'imageText':
      return home.imageText.title || 'Untitled';
    case 'testimonials':
      return home.testimonials.items.length
        ? `${home.testimonials.items.length} testimonials`
        : 'None yet: hidden';
    case 'promises':
      return settings.promises.length ? `${settings.promises.length} promises` : 'None: hidden';
    case 'newsletter':
      return settings.newsletter.title;
  }
}

function SectionFields({
  type,
  settings,
  update,
  errors,
  choices,
}: {
  type: HomeSectionType;
  settings: StoreSettings;
  update: Update;
  errors: Errors;
  choices: Choices;
}) {
  const { hero, home, story, quote, newsletter } = settings;
  const setHero = (patch: Partial<StoreSettings['hero']>) =>
    update((s) => ({ ...s, hero: { ...s.hero, ...patch } }));
  const setHome = <K extends keyof StoreSettings['home']>(
    key: K,
    patch: Partial<StoreSettings['home'][K]>
  ) =>
    update((s) => ({
      ...s,
      home: { ...s.home, [key]: { ...(s.home[key] as object), ...patch } },
    }));
  const headings = (
    key: 'featured' | 'collections' | 'products' | 'imageText' | 'testimonials'
  ) => (
    <div className="grid gap-4 sm:grid-cols-2">
      <Text
        label="Eyebrow"
        path={`home.${key}.eyebrow`}
        value={home[key].eyebrow}
        max={60}
        errors={errors}
        onChange={(v) => setHome(key, { eyebrow: v })}
      />
      <Text
        label="Heading"
        path={`home.${key}.title`}
        value={home[key].title}
        max={120}
        errors={errors}
        onChange={(v) => setHome(key, { title: v })}
      />
    </div>
  );

  switch (type) {
    case 'hero':
      return (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Text
              label="Eyebrow"
              path="hero.eyebrow"
              value={hero.eyebrow}
              max={60}
              errors={errors}
              onChange={(v) => setHero({ eyebrow: v })}
            />
            <Text
              label="Headline"
              path="hero.title"
              value={hero.title}
              max={120}
              errors={errors}
              onChange={(v) => setHero({ title: v })}
            />
          </div>
          <Text
            label="Introduction"
            path="hero.subtitle"
            value={hero.subtitle}
            max={300}
            rows={3}
            errors={errors}
            onChange={(v) => setHero({ subtitle: v })}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Text
              label="Main button"
              path="hero.primaryCta"
              value={hero.primaryCta}
              max={40}
              errors={errors}
              onChange={(v) => setHero({ primaryCta: v })}
            />
            <Text
              label="Main button link"
              path="hero.primaryHref"
              value={hero.primaryHref}
              max={300}
              errors={errors}
              hint="A page on this site, like /shop or /collections/new, or an https:// address"
              onChange={(v) => setHero({ primaryHref: v })}
            />
            <Text
              label="Second link"
              path="hero.secondaryCta"
              value={hero.secondaryCta}
              max={40}
              errors={errors}
              hint="Empty hides it"
              onChange={(v) => setHero({ secondaryCta: v })}
            />
            <Text
              label="Second link target"
              path="hero.secondaryHref"
              value={hero.secondaryHref}
              max={300}
              errors={errors}
              onChange={(v) => setHero({ secondaryHref: v })}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <ImageField
              label="Photograph"
              path="hero.image"
              value={hero.image}
              aspect="aspect-[4/5]"
              errors={errors}
              hint="Optional; shown beside the headline. Portrait works best."
              onChange={(image) => setHero({ image })}
            />
            {hero.image ? (
              <Text
                label="Describe the photograph"
                path="hero.imageAlt"
                value={hero.imageAlt}
                max={200}
                errors={errors}
                hint="For screen readers and search engines"
                onChange={(v) => setHero({ imageAlt: v })}
              />
            ) : null}
          </div>
          <Items
            label="Highlights"
            path="hero.highlights"
            items={hero.highlights}
            max={3}
            errors={errors}
            onChange={(items) => setHero({ highlights: items })}
          />
        </>
      );
    case 'featured':
      return (
        <>
          {headings('featured')}
          <Picker
            label="Products"
            path="home.featured.productIds"
            options={choices.products}
            value={home.featured.productIds}
            max={8}
            errors={errors}
            emptyHint="None chosen: the products marked “featured” in the editor are shown, or else the newest four."
            onChange={(productIds) => setHome('featured', { productIds })}
          />
        </>
      );
    case 'collections':
      return (
        <>
          {headings('collections')}
          <Picker
            label="Collections"
            path="home.collections.categoryIds"
            options={choices.categories}
            value={home.collections.categoryIds}
            max={6}
            errors={errors}
            emptyHint="None chosen: every collection with something on sale is shown, in the studio's order."
            onChange={(categoryIds) => setHome('collections', { categoryIds })}
          />
        </>
      );
    case 'products':
      return (
        <>
          {headings('products')}
          <label className="block text-body-sm">
            <span className="font-medium">How many</span>
            <select
              className={inputClass}
              value={home.products.count}
              onChange={(event) => setHome('products', { count: Number(event.target.value) })}
            >
              {[2, 3, 4, 6, 8, 12, 16, 24].map((count) => (
                <option key={count} value={count}>
                  {count}
                </option>
              ))}
            </select>
          </label>
        </>
      );
    case 'story':
      return (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Text
              label="Eyebrow"
              path="story.eyebrow"
              value={story.eyebrow}
              max={60}
              errors={errors}
              onChange={(v) => update((s) => ({ ...s, story: { ...s.story, eyebrow: v } }))}
            />
            <Text
              label="Heading"
              path="story.title"
              value={story.title}
              max={120}
              errors={errors}
              onChange={(v) => update((s) => ({ ...s, story: { ...s.story, title: v } }))}
            />
          </div>
          <Items
            label="Steps"
            path="story.steps"
            items={story.steps}
            max={4}
            errors={errors}
            onChange={(steps) => update((s) => ({ ...s, story: { ...s.story, steps } }))}
          />
          <p className="text-caption text-muted-foreground">
            The steps also appear on the about page.
          </p>
        </>
      );
    case 'quote':
      return (
        <>
          <Text
            label="Quote"
            path="quote.text"
            value={quote.text}
            max={240}
            rows={2}
            errors={errors}
            onChange={(v) => update((s) => ({ ...s, quote: { ...s.quote, text: v } }))}
          />
          <Text
            label="Attribution"
            path="quote.attribution"
            value={quote.attribution}
            max={80}
            errors={errors}
            onChange={(v) => update((s) => ({ ...s, quote: { ...s.quote, attribution: v } }))}
          />
        </>
      );
    case 'imageText':
      return (
        <>
          {headings('imageText')}
          <Text
            label="Text"
            path="home.imageText.text"
            value={home.imageText.text}
            max={1000}
            rows={4}
            errors={errors}
            hint="Separate paragraphs with a blank line"
            onChange={(v) => setHome('imageText', { text: v })}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <ImageField
              label="Photograph"
              path="home.imageText.image"
              value={home.imageText.image}
              errors={errors}
              onChange={(image) => setHome('imageText', { image })}
            />
            <div className="space-y-4">
              {home.imageText.image ? (
                <Text
                  label="Describe the photograph"
                  path="home.imageText.imageAlt"
                  value={home.imageText.imageAlt}
                  max={200}
                  errors={errors}
                  onChange={(v) => setHome('imageText', { imageAlt: v })}
                />
              ) : null}
              <label className="block text-body-sm">
                <span className="font-medium">Photograph on the</span>
                <select
                  className={inputClass}
                  value={home.imageText.imageSide}
                  onChange={(event) =>
                    setHome('imageText', { imageSide: event.target.value as 'left' | 'right' })
                  }
                >
                  <option value="left">Left</option>
                  <option value="right">Right</option>
                </select>
              </label>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Text
              label="Link text"
              path="home.imageText.ctaLabel"
              value={home.imageText.ctaLabel}
              max={40}
              errors={errors}
              hint="Empty hides the link"
              onChange={(v) => setHome('imageText', { ctaLabel: v })}
            />
            <Text
              label="Link target"
              path="home.imageText.ctaHref"
              value={home.imageText.ctaHref}
              max={300}
              errors={errors}
              onChange={(v) => setHome('imageText', { ctaHref: v })}
            />
          </div>
        </>
      );
    case 'testimonials': {
      const items = home.testimonials.items;
      const setItem = (index: number, patch: Partial<Testimonial>) =>
        setHome('testimonials', {
          items: items.map((item, i) => (i === index ? { ...item, ...patch } : item)),
        });
      return (
        <>
          {headings('testimonials')}
          <fieldset className="space-y-4">
            <legend className="text-body-sm font-medium">
              Testimonials <span className="font-normal text-muted-foreground">(up to 6)</span>
            </legend>
            {items.map((item, index) => (
              <div key={index} className="space-y-3 rounded-md border border-border p-3">
                <Text
                  label="Quote"
                  path={`home.testimonials.items.${index}.quote`}
                  value={item.quote}
                  max={400}
                  rows={2}
                  errors={errors}
                  onChange={(v) => setItem(index, { quote: v })}
                />
                <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-start">
                  <Text
                    label="Name"
                    path={`home.testimonials.items.${index}.name`}
                    value={item.name}
                    max={80}
                    errors={errors}
                    onChange={(v) => setItem(index, { name: v })}
                  />
                  <Text
                    label="Detail"
                    path={`home.testimonials.items.${index}.detail`}
                    value={item.detail}
                    max={80}
                    errors={errors}
                    hint="Optional, e.g. a city"
                    onChange={(v) => setItem(index, { detail: v })}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="sm:mt-6"
                    aria-label={`Remove testimonial ${index + 1}`}
                    onClick={() =>
                      setHome('testimonials', { items: items.filter((_, i) => i !== index) })
                    }
                  >
                    <Minus />
                  </Button>
                </div>
              </div>
            ))}
            {errors['home.testimonials.items'] ? (
              <p className="text-caption text-destructive">{errors['home.testimonials.items']}</p>
            ) : null}
            {items.length < 6 ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setHome('testimonials', {
                    items: [...items, { quote: '', name: '', detail: '' }],
                  })
                }
              >
                <Plus /> Add
              </Button>
            ) : null}
          </fieldset>
        </>
      );
    }
    case 'promises':
      return (
        <Items
          label="Promises"
          path="promises"
          items={settings.promises}
          max={3}
          errors={errors}
          onChange={(promises) => update((s) => ({ ...s, promises }))}
        />
      );
    case 'newsletter':
      return (
        <>
          <Text
            label="Heading"
            path="newsletter.title"
            value={newsletter.title}
            max={80}
            errors={errors}
            onChange={(v) => update((s) => ({ ...s, newsletter: { ...s.newsletter, title: v } }))}
          />
          <Text
            label="Text"
            path="newsletter.text"
            value={newsletter.text}
            max={240}
            rows={2}
            errors={errors}
            onChange={(v) => update((s) => ({ ...s, newsletter: { ...s.newsletter, text: v } }))}
          />
          <Toggle
            label="Also in the footer of every page"
            checked={newsletter.inFooter}
            hint="Sign-ups arrive in the studio under Messages → Newsletter."
            onChange={(inFooter) =>
              update((s) => ({ ...s, newsletter: { ...s.newsletter, inFooter } }))
            }
          />
        </>
      );
  }
}

/**
 * The home page as an ordered list of predefined sections: each can be switched on or off, moved,
 * and opened to edit what it shows. Not a page builder: the sections and their layouts are fixed.
 */
export function HomeSections({
  settings,
  update,
  errors,
  choices,
}: {
  settings: StoreSettings;
  update: Update;
  errors: Errors;
  choices: Choices;
}) {
  const [open, setOpen] = useState<HomeSectionType | null>(null);
  const sections = settings.home.sections;
  const setSections = (next: StoreSettings['home']['sections']) =>
    update((s) => ({ ...s, home: { ...s.home, sections: next } }));
  const move = (index: number, step: -1 | 1) => {
    const next = [...sections];
    [next[index], next[index + step]] = [next[index + step], next[index]];
    setSections(next);
  };
  const hasError = (type: HomeSectionType) => {
    const prefixes: Record<HomeSectionType, string[]> = {
      hero: ['hero.'],
      featured: ['home.featured.'],
      collections: ['home.collections.'],
      products: ['home.products.'],
      story: ['story.'],
      quote: ['quote.'],
      imageText: ['home.imageText.'],
      testimonials: ['home.testimonials.'],
      promises: ['promises'],
      newsletter: ['newsletter.'],
    };
    return Object.keys(errors).some((path) =>
      prefixes[type].some((prefix) => path.startsWith(prefix))
    );
  };

  return (
    <div>
      {errors['home.sections'] ? (
        <p className="mb-3 text-caption text-destructive">{errors['home.sections']}</p>
      ) : null}
      <ol className="divide-y divide-border rounded-md border border-border">
        {sections.map((section, index) => {
          const expanded = open === section.type || hasError(section.type);
          const name = HOME_SECTIONS[section.type];
          return (
            <li key={section.type}>
              <div className="flex items-center gap-2 px-3 py-2.5">
                <input
                  type="checkbox"
                  checked={section.enabled}
                  aria-label={`Show ${name}`}
                  onChange={(event) =>
                    setSections(
                      sections.map((other) =>
                        other.type === section.type
                          ? { ...other, enabled: event.target.checked }
                          : other
                      )
                    )
                  }
                  className="h-4 w-4 shrink-0 rounded-md border-border text-foreground focus:ring-0 focus:ring-offset-0 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                />
                <button
                  type="button"
                  aria-expanded={expanded}
                  aria-controls={`home-section-${section.type}`}
                  onClick={() => setOpen(open === section.type ? null : section.type)}
                  className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left"
                >
                  <span className="min-w-0 flex-1">
                    <span
                      className={cn(
                        'block text-body-sm font-medium',
                        !section.enabled && 'text-muted-foreground'
                      )}
                    >
                      {name}
                      {section.enabled ? null : (
                        <span className="ml-2 text-caption font-normal">Hidden</span>
                      )}
                      {hasError(section.type) ? (
                        <span className="ml-2 text-caption font-normal text-destructive">
                          Needs attention
                        </span>
                      ) : null}
                    </span>
                    <span className="block truncate text-caption text-muted-foreground">
                      {summary(section.type, settings)}
                    </span>
                  </span>
                  <ChevronDown
                    aria-hidden="true"
                    className={cn(
                      'h-4 w-4 shrink-0 transition-transform',
                      expanded && 'rotate-180'
                    )}
                  />
                </button>
                <Button
                  type="button"
                  variant="ghost"
                  size="iconSm"
                  disabled={index === 0}
                  aria-label={`Move ${name} up`}
                  onClick={() => move(index, -1)}
                >
                  <ArrowUp />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="iconSm"
                  disabled={index === sections.length - 1}
                  aria-label={`Move ${name} down`}
                  onClick={() => move(index, 1)}
                >
                  <ArrowDown />
                </Button>
              </div>
              {expanded ? (
                <div
                  id={`home-section-${section.type}`}
                  className="space-y-4 border-t border-border bg-surface-muted/40 p-4"
                >
                  <SectionFields
                    type={section.type}
                    settings={settings}
                    update={update}
                    errors={errors}
                    choices={choices}
                  />
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
