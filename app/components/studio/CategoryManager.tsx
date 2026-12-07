'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/app/components/ui/button';
import type { StudioCategory } from '@/app/db/queries/studio';

const inputClass = 'mt-1 block h-10 w-full border border-input bg-background px-3 text-body-sm';

async function call(url: string, init: RequestInit) {
  const response = await fetch(url, init);
  const data = (await response.json().catch(() => ({}))) as {
    error?: string;
    fields?: Record<string, string>;
  };
  if (!response.ok) throw Object.assign(new Error(data.error ?? 'Something went wrong'), data);
  return data;
}

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

/** Name, URL and description; used for new and existing collections. */
function CategoryForm({
  initial,
  slugLocked,
  onSubmit,
  onCancel,
  submitLabel,
}: {
  initial: { name: string; slug: string; description: string };
  slugLocked?: boolean;
  onSubmit: (values: { name: string; slug: string; description: string }) => Promise<void>;
  onCancel?: () => void;
  submitLabel: string;
}) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setErrors({});
    try {
      await onSubmit(values);
    } catch (error) {
      const fields = (error as { fields?: Record<string, string> }).fields;
      setErrors(fields ?? { _: (error as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-[1fr_1fr_2fr_auto] sm:items-start">
      <label className="text-body-sm">
        <span className="font-medium">Name</span>
        <input
          className={inputClass}
          value={values.name}
          maxLength={80}
          aria-invalid={errors.name ? true : undefined}
          onChange={(event) => setValues({ ...values, name: event.target.value })}
        />
        <span className="text-caption text-destructive">{errors.name}</span>
      </label>
      <label className="text-body-sm">
        <span className="font-medium">URL</span>
        <input
          className={inputClass}
          value={values.slug}
          disabled={slugLocked}
          placeholder="from the name"
          aria-invalid={errors.slug ? true : undefined}
          onChange={(event) => setValues({ ...values, slug: event.target.value.toLowerCase() })}
        />
        <span className="text-caption text-destructive">{errors.slug}</span>
        {slugLocked ? (
          <span className="block text-caption text-muted-foreground">
            Locked while products are on sale
          </span>
        ) : null}
      </label>
      <label className="text-body-sm">
        <span className="font-medium">Description</span>
        <input
          className={inputClass}
          value={values.description}
          maxLength={500}
          onChange={(event) => setValues({ ...values, description: event.target.value })}
        />
        <span className="text-caption text-destructive">{errors.description ?? errors._}</span>
      </label>
      <div className="flex gap-2 sm:mt-6">
        <Button type="submit" disabled={busy}>
          {submitLabel}
        </Button>
        {onCancel ? (
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        ) : null}
      </div>
    </form>
  );
}

export function CategoryManager({ categories }: { categories: StudioCategory[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (action: () => Promise<unknown>, done: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await action();
      toast.success(done);
      router.refresh();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const move = (index: number, by: -1 | 1) => {
    const order = categories.map((category) => category.id);
    [order[index], order[index + by]] = [order[index + by], order[index]];
    run(() => call('/api/admin/categories', json('PUT', { order })), 'Order saved');
  };

  const remove = (category: StudioCategory) => {
    const others = categories.filter((other) => other.id !== category.id);
    let query = '';
    if (category.products > 0) {
      const names = others.map((other, i) => `${i + 1}. ${other.name}`).join('\n');
      const pick = window.prompt(
        `${category.products} products are in “${category.name}”. Move them to which collection?\n${names}\nEnter its number:`
      );
      const target = others[Number(pick) - 1];
      if (!target) return;
      query = `?move_to=${target.id}`;
      if (
        !window.confirm(
          `Move ${category.products} products to “${target.name}” and delete “${category.name}”?`
        )
      )
        return;
    } else if (!window.confirm(`Delete “${category.name}”?`)) {
      return;
    }
    run(
      () => call(`/api/admin/categories/${category.id}${query}`, { method: 'DELETE' }),
      'Collection deleted'
    );
  };

  const setImage = (category: StudioCategory, file: File) => {
    const form = new FormData();
    form.append('file', file);
    run(
      () => call(`/api/admin/categories/${category.id}/image`, { method: 'POST', body: form }),
      'Image saved'
    );
  };

  return (
    <div className="space-y-6">
      <section className="border border-border bg-background p-4">
        <h2 className="eyebrow mb-3">New collection</h2>
        <CategoryForm
          key={categories.length}
          initial={{ name: '', slug: '', description: '' }}
          submitLabel="Create"
          onSubmit={async (values) => {
            await call('/api/admin/categories', json('POST', values));
            toast.success('Collection created');
            router.refresh();
          }}
        />
      </section>

      <section className="border border-border bg-background">
        <h2 className="sr-only">Collections in shop order</h2>
        <ol className="divide-y divide-border">
          {categories.map((category, index) => (
            <li key={category.id} className="p-4">
              {editing === category.id ? (
                <CategoryForm
                  initial={{
                    name: category.name,
                    slug: category.slug,
                    description: category.description,
                  }}
                  slugLocked={category.active > 0}
                  submitLabel="Save"
                  onCancel={() => setEditing(null)}
                  onSubmit={async (values) => {
                    await call(`/api/admin/categories/${category.id}`, json('PATCH', values));
                    setEditing(null);
                    toast.success('Saved');
                    router.refresh();
                  }}
                />
              ) : (
                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex flex-col">
                    <button
                      type="button"
                      disabled={busy || index === 0}
                      onClick={() => move(index, -1)}
                      aria-label={`Move ${category.name} up`}
                      className="disabled:opacity-30"
                    >
                      <ArrowUp className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      disabled={busy || index === categories.length - 1}
                      onClick={() => move(index, 1)}
                      aria-label={`Move ${category.name} down`}
                      className="disabled:opacity-30"
                    >
                      <ArrowDown className="h-4 w-4" />
                    </button>
                  </div>
                  <span className="media-frame relative block aspect-square w-12 shrink-0">
                    {category.image ? (
                      <Image
                        src={category.image}
                        alt=""
                        fill
                        sizes="48px"
                        className="object-cover"
                      />
                    ) : null}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{category.name}</p>
                    <p className="text-caption text-muted-foreground">
                      /collections/{category.slug} ·{' '}
                      <Link
                        href={`/admin/products?category=${category.id}`}
                        className="link-underline"
                      >
                        {category.products} products ({category.active} on sale)
                      </Link>
                    </p>
                    {category.description ? (
                      <p className="text-caption text-muted-foreground">{category.description}</p>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-3 text-caption">
                    <button
                      type="button"
                      onClick={() => setEditing(category.id)}
                      className="link-underline"
                    >
                      Edit
                    </button>
                    <label className="cursor-pointer link-underline">
                      {category.image ? 'Change image' : 'Add image'}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/avif"
                        className="sr-only"
                        disabled={busy}
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          event.target.value = '';
                          if (file) setImage(category, file);
                        }}
                      />
                    </label>
                    {category.image ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          run(
                            () =>
                              call(`/api/admin/categories/${category.id}/image`, {
                                method: 'DELETE',
                              }),
                            'Image removed'
                          )
                        }
                        className="link-underline"
                      >
                        Remove image
                      </button>
                    ) : null}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => remove(category)}
                      className="link-underline text-destructive"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ol>
      </section>
      <p className="text-caption text-muted-foreground">
        The shop lists collections in this order. A collection’s image is used as its cover only
        while it has no products with photographs. Products are assigned to a collection in the
        product editor.
      </p>
    </div>
  );
}
