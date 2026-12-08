'use client';

import { useRef, useState } from 'react';
import Image from 'next/image';
import { ArrowDown, ArrowUp, Minus, Plus, X } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/app/components/ui/button';
import { Spinner } from '@/app/components/ui/spinner';
import type { TextItem } from '@/app/lib/settings';

export const inputClass =
  'mt-1 block h-10 w-full rounded-md border border-input bg-background px-3 text-body-sm';
export const areaClass =
  'mt-1 block w-full rounded-md border border-input bg-background px-3 py-2 text-body-sm';

export type Errors = Record<string, string>;

function Hint({ error, hint }: { error?: string; hint?: string }) {
  if (error) return <span className="block text-caption text-destructive">{error}</span>;
  if (hint) return <span className="block text-caption text-muted-foreground">{hint}</span>;
  return null;
}

export function Text({
  label,
  path,
  value,
  onChange,
  errors,
  max,
  hint,
  rows,
  type = 'text',
  placeholder,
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
  placeholder?: string;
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
          placeholder={placeholder}
          aria-invalid={error ? true : undefined}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <input
          className={inputClass}
          type={type}
          value={value}
          maxLength={max}
          placeholder={placeholder}
          aria-invalid={error ? true : undefined}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
      <Hint error={error} hint={hint} />
    </label>
  );
}

export function Toggle({
  label,
  checked,
  onChange,
  hint,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  hint?: string;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 text-body-sm">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-0.5 h-4 w-4 rounded-md border-border text-foreground focus:ring-0 focus:ring-offset-0 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      />
      <span>
        <span className="font-medium">{label}</span>
        <Hint hint={hint} />
      </span>
    </label>
  );
}

export function Items({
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

export function Section({
  id,
  title,
  description,
  children,
}: {
  id?: string;
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-6 rounded-md border border-border bg-background p-5">
      <h2 className="font-serif text-h4">{title}</h2>
      {description ? (
        <p className="mt-1 max-w-measure text-body-sm text-muted-foreground">{description}</p>
      ) : null}
      <div className="mt-5 space-y-4">{children}</div>
    </section>
  );
}

const ACCEPT = 'image/jpeg,image/png,image/webp,image/avif';

/**
 * An image for the settings: uploaded at once (re-encoded by the server), used when the settings
 * are saved. Removing only clears the field; the file is deleted after a save that no longer
 * uses it.
 */
export function ImageField({
  label,
  path,
  value,
  onChange,
  errors,
  hint,
  aspect = 'aspect-[4/3]',
}: {
  label: string;
  path: string;
  value: string | null;
  onChange: (value: string | null) => void;
  errors: Errors;
  hint?: string;
  aspect?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const upload = async (file: File) => {
    if (file.size > 4 * 1024 * 1024) {
      setUploadError('Images can be at most 4 MB');
      return;
    }
    setBusy(true);
    setUploadError(null);
    try {
      const form = new FormData();
      form.append('file', file);
      const response = await fetch('/api/admin/media', { method: 'POST', body: form });
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        image?: { url: string };
      };
      if (!response.ok || !data.image) throw new Error(data.error ?? 'Upload failed');
      onChange(data.image.url);
      toast.success('Image uploaded — save the settings to use it');
    } catch (error) {
      setUploadError((error as Error).message);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };

  return (
    <div className="text-body-sm">
      <span className="font-medium">{label}</span>
      <div className="mt-1 flex items-start gap-3">
        <span
          className={`media-frame relative block w-28 shrink-0 border border-border bg-surface-muted ${aspect}`}
        >
          {value ? (
            <Image src={value} alt="" fill sizes="112px" className="object-contain" />
          ) : (
            <span className="absolute inset-0 flex items-center justify-center text-caption text-muted-foreground">
              None
            </span>
          )}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={input}
            type="file"
            accept={ACCEPT}
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) upload(file);
            }}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => input.current?.click()}
          >
            {busy ? <Spinner className="h-3.5 w-3.5" /> : null}
            {value ? 'Replace' : 'Upload'}
          </Button>
          {value ? (
            <Button type="button" variant="ghost" size="sm" onClick={() => onChange(null)}>
              <X /> Remove
            </Button>
          ) : null}
        </div>
      </div>
      <Hint error={uploadError ?? errors[path]} hint={hint} />
    </div>
  );
}

/** An ordered choice of up to `max` items from `options` (products, collections). */
export function Picker({
  label,
  path,
  options,
  value,
  max,
  onChange,
  errors,
  emptyHint,
}: {
  label: string;
  path: string;
  options: { id: string; name: string; note?: string }[];
  value: string[];
  max: number;
  onChange: (value: string[]) => void;
  errors: Errors;
  emptyHint: string;
}) {
  const byId = new Map(options.map((option) => [option.id, option]));
  const remaining = options.filter((option) => !value.includes(option.id));
  const move = (index: number, step: -1 | 1) => {
    const next = [...value];
    [next[index], next[index + step]] = [next[index + step], next[index]];
    onChange(next);
  };
  return (
    <fieldset className="space-y-2 text-body-sm">
      <legend className="font-medium">
        {label} <span className="font-normal text-muted-foreground">(up to {max})</span>
      </legend>
      {value.length === 0 ? (
        <p className="text-caption text-muted-foreground">{emptyHint}</p>
      ) : (
        <ol className="divide-y divide-border rounded-md border border-border">
          {value.map((id, index) => {
            const option = byId.get(id);
            return (
              <li key={id} className="flex items-center justify-between gap-2 px-3 py-2">
                <span className="min-w-0 truncate">
                  {option?.name ?? 'No longer available'}
                  {option?.note ? (
                    <span className="ml-2 text-caption text-muted-foreground">{option.note}</span>
                  ) : null}
                </span>
                <span className="flex shrink-0 items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="iconSm"
                    disabled={index === 0}
                    aria-label={`Move ${option?.name ?? 'item'} up`}
                    onClick={() => move(index, -1)}
                  >
                    <ArrowUp />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="iconSm"
                    disabled={index === value.length - 1}
                    aria-label={`Move ${option?.name ?? 'item'} down`}
                    onClick={() => move(index, 1)}
                  >
                    <ArrowDown />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="iconSm"
                    aria-label={`Remove ${option?.name ?? 'item'}`}
                    onClick={() => onChange(value.filter((other) => other !== id))}
                  >
                    <X />
                  </Button>
                </span>
              </li>
            );
          })}
        </ol>
      )}
      {value.length < max && remaining.length > 0 ? (
        <select
          className={inputClass}
          value=""
          aria-label={`Add to ${label.toLowerCase()}`}
          onChange={(event) => event.target.value && onChange([...value, event.target.value])}
        >
          <option value="">Add…</option>
          {remaining.map((option) => (
            <option key={option.id} value={option.id}>
              {option.name}
              {option.note ? ` (${option.note})` : ''}
            </option>
          ))}
        </select>
      ) : null}
      <Hint error={errors[path]} />
    </fieldset>
  );
}

/** A colour that may be left to the theme. */
export function ColourField({
  label,
  path,
  value,
  fallback,
  onChange,
  errors,
  hint,
}: {
  label: string;
  path: string;
  value: string | null;
  /** Shown in the picker while the theme's own colour is used. */
  fallback: string;
  onChange: (value: string | null) => void;
  errors: Errors;
  hint?: string;
}) {
  return (
    <div className="text-body-sm">
      <span className="font-medium" id={`${path}-label`}>
        {label}
      </span>
      <span className="mt-1 flex items-center gap-2">
        <input
          type="color"
          className="h-10 w-12 cursor-pointer rounded-md border border-input bg-background"
          value={value ?? fallback}
          onChange={(event) => onChange(event.target.value)}
          aria-labelledby={`${path}-label`}
          aria-invalid={errors[path] ? true : undefined}
        />
        {value ? (
          <Button type="button" variant="link" onClick={() => onChange(null)}>
            Use the theme’s own
          </Button>
        ) : (
          <span className="text-caption text-muted-foreground">Theme default</span>
        )}
      </span>
      <Hint error={errors[path]} hint={hint} />
    </div>
  );
}
