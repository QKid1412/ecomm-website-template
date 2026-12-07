import type { ProductStatus } from './types';

/** draft: hidden · active: on sale · archived: page kept, not for sale. */
export const PRODUCT_STATUSES: readonly ProductStatus[] = ['draft', 'active', 'archived'];
