'use client';

import { useEffect, useId, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';

import { Button } from '@/app/components/ui/button';
import { Spinner } from '@/app/components/ui/spinner';
import { Notice } from '@/app/components/ui/states';
import type { StudioProduct } from '@/app/db/queries/studio';
import { STATUS_MOVES } from '@/app/lib/studio/product-input';
import type { ProductStatus } from '@/app/lib/types';
import { cn } from '@/app/lib/utils';
import { slugify } from '@/app/lib/variants';

import { ImageManager } from './ImageManager';
import { StockAdjuster } from './StockAdjuster';

interface VariantForm {
  key: string;
  id?: string;
  option1: string;
  option2: string;
  sku: string;
  price: string;
  /** Opening stock; only for new variants. */
  stock: string;
  isActive: boolean;
}

interface FormState {
  name: string;
  slug: string;
  status: ProductStatus;
  description: string;
  seoTitle: string;
  seoDescription: string;
  categoryId: string;
  isFeatured: boolean;
  options: string[];
  variants: VariantForm[];
}

const newVariant = (): VariantForm => ({
  key: crypto.randomUUID(),
  option1: '',
  option2: '',
  sku: '',
  price: '',
  stock: '0',
  isActive: true,
});

function initialState(product?: StudioProduct): FormState {
  if (!product) {
    return {
      name: '',
      slug: '',
      status: 'draft',
      description: '',
      seoTitle: '',
      seoDescription: '',
      categoryId: '',
      isFeatured: false,
      options: [],
      variants: [newVariant()],
    };
  }
  return {
    name: product.name,
    slug: product.slug,
    status: product.status,
    description: product.description,
    seoTitle: product.seoTitle,
    seoDescription: product.seoDescription,
    categoryId: product.categoryId ?? '',
    isFeatured: product.isFeatured,
    options: product.options,
    variants: product.variants.map((variant) => ({
      key: variant.id,
      id: variant.id,
      option1: variant.option1 ?? '',
      option2: variant.option2 ?? '',
      sku: variant.sku ?? '',
      price: variant.price,
      stock: '',
      isActive: variant.isActive,
    })),
  };
}

/** The request body: known fields only; existing variants never carry stock. */
function toPayload(state: FormState, product?: StudioProduct) {
  return {
    name: state.name,
    ...(state.slug ? { slug: state.slug } : {}),
    status: state.status,
    description: state.description,
    seo_title: state.seoTitle,
    seo_description: state.seoDescription,
    category_id: state.categoryId || null,
    is_featured: state.isFeatured,
    options: state.options,
    variants: state.variants.map((variant) => ({
      ...(variant.id ? { id: variant.id } : { stock: Number(variant.stock) }),
      option1: state.options.length > 0 ? variant.option1 : null,
      option2: state.options.length > 1 ? variant.option2 : null,
      sku: variant.sku,
      price: variant.price,
      is_active: variant.isActive,
    })),
    ...(product ? { updated_at: product.updatedAt } : {}),
  };
}

const inputClass =
  'mt-1 block h-10 w-full border border-input bg-background px-3 text-body-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-foreground disabled:bg-surface-muted';

function Field({
  label,
  error,
  hint,
  required,
  children,
}: {
  label: string;
  error?: string;
  hint?: React.ReactNode;
  required?: boolean;
  children: (props: { 'aria-invalid'?: boolean; 'aria-describedby'?: string }) => React.ReactNode;
}) {
  const id = useId();
  return (
    <label className="block text-body-sm">
      <span className="font-medium">
        {label}
        {required ? <span className="text-muted-foreground"> (required)</span> : null}
      </span>
      {children({ 'aria-invalid': error ? true : undefined, 'aria-describedby': `${id}-note` })}
      <span id={`${id}-note`} className="mt-1 block text-caption">
        {error ? <span className="text-destructive">{error}</span> : null}
        {!error && hint ? <span className="text-muted-foreground">{hint}</span> : null}
      </span>
    </label>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border border-border bg-background p-4 sm:p-5">
      <h2 className="eyebrow mb-4">{title}</h2>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

export function ProductEditor({
  product,
  categories,
}: {
  product?: StudioProduct;
  categories: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [initial] = useState(() => initialState(product));
  const [state, setState] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const dirty = JSON.stringify(state) !== JSON.stringify(initial);
  const slugLocked = Boolean(product && product.status !== 'draft');
  const statuses = product ? STATUS_MOVES[product.status] : (['draft', 'active'] as const);

  // Leaving with unsaved changes asks first: reloads and closing the tab, and links in the app.
  useEffect(() => {
    if (!dirty) return;
    const beforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    const onClick = (event: MouseEvent) => {
      const link = (event.target as HTMLElement).closest('a[href]') as HTMLAnchorElement | null;
      if (!link || link.target === '_blank' || link.origin !== window.location.origin) return;
      if (!window.confirm('Leave without saving your changes?')) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener('beforeunload', beforeUnload);
    document.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('beforeunload', beforeUnload);
      document.removeEventListener('click', onClick, true);
    };
  }, [dirty]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setState((current) => ({ ...current, [key]: value }));
  const setVariant = (index: number, changes: Partial<VariantForm>) =>
    setState((current) => ({
      ...current,
      variants: current.variants.map((variant, i) =>
        i === index ? { ...variant, ...changes } : variant
      ),
    }));
  const removeOption = (index: number) =>
    setState((current) => ({
      ...current,
      options: current.options.filter((_, i) => i !== index),
      variants: current.variants.map((variant) =>
        index === 0
          ? { ...variant, option1: variant.option2, option2: '' }
          : { ...variant, option2: '' }
      ),
    }));

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const publishing = state.status === 'active' && product?.status !== 'active';
    if (
      publishing &&
      !product?.images.length &&
      !window.confirm(
        'This product has no photos yet, so the shop will show a placeholder. Put it on sale anyway?'
      )
    ) {
      return;
    }
    setSaving(true);
    setErrors({});
    setMessage(null);
    try {
      const response = await fetch(
        product ? `/api/admin/products/${product.id}` : '/api/admin/products',
        {
          method: product ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(toPayload(state, product)),
        }
      );
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        fields?: Record<string, string>;
        product?: { id: string };
      };
      if (!response.ok) {
        setErrors(data.fields ?? {});
        setMessage(data.error ?? 'Could not save');
        return;
      }
      toast.success(product ? 'Saved' : 'Product created');
      if (product) router.refresh();
      else router.push(`/admin/products/${data.product!.id}`);
    } catch {
      setMessage('Could not reach the server. Your changes are still here.');
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (
      !product ||
      !window.confirm(`Delete “${product.name}” permanently? This cannot be undone.`)
    ) {
      return;
    }
    const response = await fetch(`/api/admin/products/${product.id}`, { method: 'DELETE' });
    const data = (await response.json().catch(() => ({}))) as { error?: string };
    if (!response.ok) return toast.error(data.error ?? 'Could not delete');
    toast.success('Product deleted');
    router.push('/admin/products');
  };

  const variantError = (index: number, field: string) => errors[`variants.${index}.${field}`];

  return (
    <form onSubmit={save} noValidate className="space-y-5">
      {message ? <Notice tone="error">{message}</Notice> : null}
      {errors._ ? <Notice tone="error">{errors._}</Notice> : null}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          <Section title="Basics">
            <Field label="Name" required error={errors.name}>
              {(aria) => (
                <input
                  {...aria}
                  className={inputClass}
                  value={state.name}
                  maxLength={120}
                  onChange={(event) => set('name', event.target.value)}
                />
              )}
            </Field>
            <Field label="Description" error={errors.description} hint="Shown on the product page.">
              {(aria) => (
                <textarea
                  {...aria}
                  rows={6}
                  maxLength={5000}
                  className={cn(inputClass, 'h-auto py-2')}
                  value={state.description}
                  onChange={(event) => set('description', event.target.value)}
                />
              )}
            </Field>
          </Section>

          <Section title="Options and variants">
            <p className="text-caption text-muted-foreground">
              Up to two options (for example Length and Colour). Each variant is one combination
              with its own price, SKU and stock. A product without options has a single variant.
            </p>
            <div className="flex flex-wrap items-end gap-3">
              {state.options.map((option, index) => (
                <div key={index} className="flex items-end gap-2">
                  <Field
                    label={`Option ${index + 1}`}
                    error={index === 0 ? errors.options : undefined}
                  >
                    {(aria) => (
                      <input
                        {...aria}
                        className={cn(inputClass, 'w-40')}
                        value={option}
                        maxLength={30}
                        onChange={(event) =>
                          set(
                            'options',
                            state.options.map((o, i) => (i === index ? event.target.value : o))
                          )
                        }
                      />
                    )}
                  </Field>
                  <button
                    type="button"
                    onClick={() => removeOption(index)}
                    className="mb-6 text-caption link-underline text-muted-foreground"
                  >
                    Remove
                  </button>
                </div>
              ))}
              {state.options.length < 2 ? (
                <button
                  type="button"
                  onClick={() => set('options', [...state.options, ''])}
                  className="mb-6 text-caption link-underline"
                >
                  Add an option
                </button>
              ) : null}
            </div>

            {errors.variants ? <Notice tone="error">{errors.variants}</Notice> : null}
            <div className="overflow-x-auto">
              <table className="w-full min-w-[40rem] text-body-sm">
                <thead>
                  <tr className="border-b border-border text-left text-caption text-muted-foreground">
                    {state.options.map((option, index) => (
                      <th key={index} scope="col" className="py-2 pr-2 font-medium">
                        {option || `Option ${index + 1}`}
                      </th>
                    ))}
                    <th scope="col" className="py-2 pr-2 font-medium">
                      Price ($)
                    </th>
                    <th scope="col" className="py-2 pr-2 font-medium">
                      SKU
                    </th>
                    <th scope="col" className="py-2 pr-2 font-medium">
                      Stock
                    </th>
                    <th scope="col" className="py-2 font-medium">
                      On sale
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {state.variants.map((variant, index) => {
                    const saved = product?.variants.find((v) => v.id === variant.id);
                    const label =
                      [variant.option1, variant.option2].filter(Boolean).join(' / ') ||
                      'This product';
                    return (
                      <tr key={variant.key} className="border-b border-border align-top">
                        {state.options.map((_, option) => {
                          const field = option === 0 ? 'option1' : 'option2';
                          return (
                            <td key={option} className="py-2 pr-2">
                              <input
                                aria-label={`${state.options[option] || `Option ${option + 1}`}, variant ${index + 1}`}
                                aria-invalid={variantError(index, field) ? true : undefined}
                                className={cn(inputClass, 'mt-0')}
                                value={variant[field]}
                                maxLength={40}
                                onChange={(event) =>
                                  setVariant(index, { [field]: event.target.value })
                                }
                              />
                              <span className="text-caption text-destructive">
                                {variantError(index, field)}
                              </span>
                            </td>
                          );
                        })}
                        <td className="py-2 pr-2">
                          <input
                            aria-label={`Price, variant ${index + 1}`}
                            aria-invalid={variantError(index, 'price') ? true : undefined}
                            inputMode="decimal"
                            className={cn(inputClass, 'mt-0 w-28')}
                            value={variant.price}
                            onChange={(event) => setVariant(index, { price: event.target.value })}
                          />
                          <span className="text-caption text-destructive">
                            {variantError(index, 'price')}
                          </span>
                        </td>
                        <td className="py-2 pr-2">
                          <input
                            aria-label={`SKU, variant ${index + 1}`}
                            aria-invalid={variantError(index, 'sku') ? true : undefined}
                            className={cn(inputClass, 'mt-0 w-36')}
                            value={variant.sku}
                            maxLength={64}
                            onChange={(event) => setVariant(index, { sku: event.target.value })}
                          />
                          <span className="text-caption text-destructive">
                            {variantError(index, 'sku')}
                          </span>
                        </td>
                        <td className="py-2 pr-2">
                          {saved ? (
                            <StockAdjuster variantId={saved.id} stock={saved.stock} label={label} />
                          ) : (
                            <>
                              <input
                                aria-label={`Opening stock, variant ${index + 1}`}
                                aria-invalid={variantError(index, 'stock') ? true : undefined}
                                inputMode="numeric"
                                className={cn(inputClass, 'mt-0 w-20')}
                                value={variant.stock}
                                onChange={(event) =>
                                  setVariant(index, { stock: event.target.value })
                                }
                              />
                              <span className="text-caption text-destructive">
                                {variantError(index, 'stock')}
                              </span>
                            </>
                          )}
                        </td>
                        <td className="py-2">
                          <input
                            type="checkbox"
                            aria-label={`On sale, variant ${index + 1}`}
                            className="mt-3 h-4 w-4"
                            checked={variant.isActive}
                            onChange={(event) =>
                              setVariant(index, { isActive: event.target.checked })
                            }
                          />
                          {!variant.id ? (
                            <button
                              type="button"
                              onClick={() =>
                                set(
                                  'variants',
                                  state.variants.filter((_, i) => i !== index)
                                )
                              }
                              className="ml-3 text-caption link-underline text-muted-foreground"
                            >
                              Remove
                            </button>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <button
              type="button"
              onClick={() => set('variants', [...state.variants, newVariant()])}
              className="text-caption link-underline"
            >
              Add a variant
            </button>
            <p className="text-caption text-muted-foreground">
              Saved variants are never deleted (orders may refer to them); take one off sale
              instead. Stock on saved variants changes only through Add or Remove stock, which asks
              for a reason and is logged.
            </p>
          </Section>

          <Section title="Search and sharing">
            <Field
              label="URL"
              error={errors.slug}
              hint={
                slugLocked
                  ? 'Locked: this product has been published and links to it must keep working.'
                  : `Leave empty to use /products/${slugify(state.name || 'product')}. Locked once published.`
              }
            >
              {(aria) => (
                <div className="mt-1 flex items-center">
                  <span className="border border-r-0 border-input bg-surface-muted px-2 py-2 text-caption">
                    /products/
                  </span>
                  <input
                    {...aria}
                    className={cn(inputClass, 'mt-0')}
                    value={state.slug}
                    disabled={slugLocked}
                    placeholder={slugify(state.name || 'product')}
                    onChange={(event) => set('slug', event.target.value.toLowerCase())}
                  />
                </div>
              )}
            </Field>
            <Field
              label="Search title"
              error={errors.seo_title}
              hint={`${state.seoTitle.length}/70 · empty uses the name`}
            >
              {(aria) => (
                <input
                  {...aria}
                  className={inputClass}
                  value={state.seoTitle}
                  maxLength={70}
                  placeholder={state.name}
                  onChange={(event) => set('seoTitle', event.target.value)}
                />
              )}
            </Field>
            <Field
              label="Search description"
              error={errors.seo_description}
              hint={`${state.seoDescription.length}/160 · empty uses the start of the description`}
            >
              {(aria) => (
                <textarea
                  {...aria}
                  rows={3}
                  maxLength={160}
                  className={cn(inputClass, 'h-auto py-2')}
                  value={state.seoDescription}
                  onChange={(event) => set('seoDescription', event.target.value)}
                />
              )}
            </Field>
          </Section>
        </div>

        <div className="space-y-5">
          <Section title="Organisation">
            <Field
              label="Status"
              error={errors.status}
              hint="Drafts are hidden; archived products keep their page but cannot be bought."
            >
              {(aria) => (
                <select
                  {...aria}
                  className={inputClass}
                  value={state.status}
                  onChange={(event) => set('status', event.target.value as ProductStatus)}
                >
                  {statuses.map((status) => (
                    <option key={status} value={status}>
                      {{ draft: 'Draft', active: 'Active (on sale)', archived: 'Archived' }[status]}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Field
              label="Collection"
              error={errors.category_id}
              hint="Required to put a product on sale."
            >
              {(aria) => (
                <select
                  {...aria}
                  className={inputClass}
                  value={state.categoryId}
                  onChange={(event) => set('categoryId', event.target.value)}
                >
                  <option value="">None</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <label className="flex items-center gap-2 text-body-sm">
              <input
                type="checkbox"
                className="h-4 w-4"
                checked={state.isFeatured}
                onChange={(event) => set('isFeatured', event.target.checked)}
              />
              Feature on the homepage
            </label>
          </Section>

          {product ? (
            <Section title="Images">
              <ImageManager productId={product.id} images={product.images} />
            </Section>
          ) : null}

          {product ? (
            <Section title="Delete">
              {product.hasOrders ? (
                <p className="text-caption text-muted-foreground">
                  This product has been ordered, so it cannot be deleted; its orders must stay
                  accurate. Set its status to Archived to take it off sale.
                </p>
              ) : (
                <>
                  <p className="text-caption text-muted-foreground">
                    Never ordered, so it can be deleted permanently.
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={remove}
                    className="text-destructive"
                  >
                    Delete this product
                  </Button>
                </>
              )}
            </Section>
          ) : null}
        </div>
      </div>

      <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center justify-end gap-3 border-t border-border bg-background/95 px-4 py-3 sm:-mx-8 sm:px-8">
        {dirty ? (
          <span className="mr-auto text-caption text-muted-foreground">Unsaved changes</span>
        ) : null}
        <Link href="/admin/products" className="text-body-sm link-underline">
          Cancel
        </Link>
        <Button type="submit" disabled={saving || (!dirty && Boolean(product))}>
          {saving ? (
            <Spinner size="sm" tone="inverse" label="Saving" />
          ) : product ? (
            'Save changes'
          ) : (
            'Create product'
          )}
        </Button>
      </div>
    </form>
  );
}
