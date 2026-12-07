import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

import type { Product } from './types';

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

/** Neutral artwork for products without a photograph (the path is also stored on such rows). */
export const PLACEHOLDER_IMAGE = '/sample/placeholder.webp';

export const getProductImage = (product: Product) =>
  product.imageUrl ||
  product.product_images?.find((image) => image.is_primary)?.image_url ||
  product.product_images?.[0]?.image_url ||
  PLACEHOLDER_IMAGE;
