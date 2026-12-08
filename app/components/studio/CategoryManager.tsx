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

interface CategoryValues {
  name: string;
  slug: string;
  description: string;
  seoTitle: string;
  seoDescription: string;
}

/** Name, URL, description and search-engine text; used for new and existing collections. */
function CategoryForm({
  initial,
  slugLocked,
  onSubmit,
  onCancel,
  submitLabel,
}: {
  initial: CategoryValues;
  slugLocked?: boolean;
  onSubmit: (values: CategoryValues) => Promise<void>;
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
      <details
        className="text-body-sm sm:order-last sm:col-span-4"
        open={Boolean(errors.seoTitle || errors.seoDescription) || undefined}
      >
        <summary className="cursor-pointer text-caption text-muted-foreground">
          Search engines (optional)
        </summary>
        <div className="mt-2 grid gap-3 sm:grid-cols-[1fr_2fr]">
          <label>
            <span className="font-medium">Title</span>
            <input
              className={inputClass}
              value={values.seoTitle}
              maxLength={70}
              placeholder={values.name || 'The collection name'}
              aria-invalid={errors.seoTitle ? true : undefined}
              onChange={(event) => setValues({ ...values, seoTitle: event.target.value })}
            />
            <span className="text-caption text-destructive">{errors.seoTitle}</span>
          </label>
          <label>
            <span className="font-medium">Description</span>
            <input
              className={inputClass}
              value={values.seoDescription}
              maxLength={160}
              placeholder="The collection description"
              aria-invalid={errors.seoDescription ? true : undefined}
              onChange={(event) => setValues({ ...values, seoDescription: event.target.value })}
            />
            <span className="text-caption text-destructive">{errors.seoDescription}</span>
          </label>
        </div>
      </details>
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
  /** The collection being deleted while its products need somewhere to go. */
  const [deleting, setDeleting] = useState<string | null>(null);
  const [moveTo, setMoveTo] = useState('');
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

  /** An empty collection is deleted after a confirmation; one with products asks where they go. */
  const remove = (category: StudioCategory) => {
    if (category.products > 0) {
      setMoveTo('');
      setDeleting(category.id);
      return;
    }
    if (!window.confirm(`Delete “${category.name}”?`)) return;
    run(
      () => call(`/api/admin/categories/${category.id}`, { method: 'DELETE' }),
      'Collection deleted'
    );
  };

  const moveAndDelete = (category: StudioCategory) => {
    if (!moveTo) return;
    run(async () => {
      await call(`/api/admin/categories/${category.id}?move_to=${moveTo}`, { method: 'DELETE' });
      setDeleting(null);
    }, 'Products moved and collection deleted');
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
          initial={{ name: '', slug: '', description: '', seoTitle: '', seoDescription: '' }}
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
                    seoTitle: category.seoTitle,
                    seoDescription: category.seoDescription,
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
                    <p className="font-medium">
                      {category.name}
                      {category.active === 0 ? (
                        <span
                          className="ml-2 rounded-sm bg-muted px-1.5 py-0.5 text-caption font-normal text-muted-foreground"
                          title="Collections with nothing on sale are not listed in the shop"
                        >
                          Nothing on sale
                        </span>
                      ) : null}
                    </p>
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
                      aria-expanded={category.products > 0 ? deleting === category.id : undefined}
                      className="link-underline text-destructive"
                    >
                      Delete
                    </button>
                  </div>
                  {deleting === category.id ? (
                    <form
                      className="basis-full border border-destructive/40 bg-surface-muted/40 p-3"
                      onSubmit={(event) => {
                        event.preventDefault();
                        moveAndDelete(category);
                      }}
                    >
                      <p className="text-body-sm">
                        {category.products === 1
                          ? `1 product is in “${category.name}”.`
                          : `${category.products} products are in “${category.name}”.`}{' '}
                        Choose where they go, then the collection is deleted.
                      </p>
                      {categories.length > 1 ? (
                        <div className="mt-3 flex flex-wrap items-end gap-3">
                          <label className="text-caption">
                            Move them to
                            <select
                              required
                              autoFocus
                              value={moveTo}
                              onChange={(event) => setMoveTo(event.target.value)}
                              className={`${inputClass} min-w-48`}
                            >
                              <option value="">Choose a collection</option>
                              {categories
                                .filter((other) => other.id !== category.id)
                                .map((other) => (
                                  <option key={other.id} value={other.id}>
                                    {other.name}
                                  </option>
                                ))}
                            </select>
                          </label>
                          <Button type="submit" variant="destructive" disabled={busy || !moveTo}>
                            Move and delete
                          </Button>
                          <Button type="button" variant="outline" onClick={() => setDeleting(null)}>
                            Cancel
                          </Button>
                        </div>
                      ) : (
                        <div className="mt-3 flex flex-wrap items-center gap-3">
                          <p className="text-caption text-muted-foreground">
                            Create another collection first, or move the products in the product
                            editor.
                          </p>
                          <Button type="button" variant="outline" onClick={() => setDeleting(null)}>
                            Close
                          </Button>
                        </div>
                      )}
                    </form>
                  ) : null}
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
