import type { Product, ProductVariant } from './types';

/** Pure variant helpers, shared by server and browser. */

export interface VariantOption {
  name: string;
  value: string;
}

/** The variant's option values paired with the product's option names, e.g. Length: 45 cm. */
export function variantOptions(
  optionNames: string[],
  variant: Pick<ProductVariant, 'option1' | 'option2'>
): VariantOption[] {
  return optionNames.flatMap((name, index) => {
    const value = index === 0 ? variant.option1 : variant.option2;
    return value ? [{ name, value }] : [];
  });
}

/** A product's option names in order, skipping unset ones, e.g. ['Size', 'Colour']. */
export const optionNames = (option1: string | null, option2: string | null) =>
  [option1, option2].filter((name): name is string => !!name);

/** "45 cm / Gold"; empty for a single-option product. */
export const variantLabel = (options: VariantOption[]) =>
  options.map((option) => option.value).join(' / ');

/** The only active variant of a product without options; null when the shopper must choose. */
export function defaultVariant(product: Pick<Product, 'options' | 'variants'>) {
  const active = product.variants.filter((variant) => variant.is_active);
  return product.options.length === 0 && active.length === 1 ? active[0] : null;
}

/** The active variant matching every chosen value, or null while a choice is missing. */
export function findVariant(
  product: Pick<Product, 'options' | 'variants'>,
  chosen: (string | null)[]
): ProductVariant | null {
  if (product.options.length === 0) return defaultVariant(product);
  return (
    product.variants.find(
      (variant) =>
        variant.is_active &&
        product.options.every(
          (_, index) => (index === 0 ? variant.option1 : variant.option2) === chosen[index]
        )
    ) ?? null
  );
}

/** Lowercase, ASCII, hyphen-separated, at most 80 characters; "product" if nothing is left. */
export function slugify(text: string): string {
  const slug = text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 80)
    .replace(/^-+|-+$/g, '');
  return slug || 'product';
}

export const isSlug = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(value) && value.length <= 80;

/** "45 cm / Gold" for a product's variant; empty for a single-option product. */
export const describeVariant = (
  product: Pick<Product, 'options'>,
  variant: Pick<ProductVariant, 'option1' | 'option2'>
) => variantLabel(variantOptions(product.options, variant));
