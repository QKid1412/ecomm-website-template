import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { MAX_QUANTITY_PER_LINE } from './checkout/payment';
import type { Category, Product, ProductVariant } from './types';
import { defaultVariant } from './variants';

/** One bag line: a variant of a product. The variant carries the price and stock. */
export interface CartItem {
  product: Product;
  variant: ProductVariant;
  quantity: number;
}

/** A line saved before variants existed (store version 1). */
interface LegacyLine {
  productId: string;
  quantity: number;
}

interface WishlistItem {
  id: string;
  product_id: string;
  product: Product;
}

interface StoreState {
  cart: CartItem[];
  legacyCart: LegacyLine[];
  products: Product[];
  isLoading: boolean;
  wishlist: WishlistItem[];
  /** Adds up to `quantity`, never beyond the variant's stock; returns how many were added. */
  addToCart: (product: Product, variant: ProductVariant, quantity?: number) => number;
  /** Re-reads prices and stock for every line (server copy when signed in, else the catalogue). */
  refreshCart: (signedIn: boolean) => Promise<void>;
  removeFromCart: (variantId: string) => Promise<void>;
  updateQuantity: (variantId: string, quantity: number) => Promise<void>;
  clearCart: () => Promise<void>;
  fetchProducts: (categoryId?: string) => Promise<void>;
  addToWishlist: (productId: string) => Promise<void>;
  removeFromWishlist: (productId: string) => Promise<void>;
  fetchWishlist: () => Promise<void>;
  fetchCart: () => Promise<void>;
  mergeCartWithServer: () => Promise<void>;
  adoptLegacyCart: () => Promise<void>;
  resetLocal: () => void;
  getCartTotal: () => number;
}

// All persistence goes through session-checked API routes; the browser never touches the database.
async function api<T>(url: string, init?: RequestInit): Promise<T | null> {
  try {
    const response = await fetch(url, {
      ...init,
      headers: init?.body
        ? { 'Content-Type': 'application/json', ...init?.headers }
        : init?.headers,
    });

    // 401 simply means "not signed in" — guests keep their local cart.
    if (response.status === 401) return null;
    if (!response.ok) throw new Error(await response.text());

    return (await response.json()) as T;
  } catch {
    return null;
  }
}

let cataloguePromise: Promise<{ categories: Category[]; products: Product[] }> | null = null;

async function fetchCatalogue() {
  if (!cataloguePromise) {
    cataloguePromise = fetch('/api/catalogue')
      .then((response) => {
        if (!response.ok) throw new Error('Catalogue unavailable');
        return response.json();
      })
      .catch((error) => {
        // Don't cache a failure — the next caller should retry.
        cataloguePromise = null;
        throw error;
      });
  }
  return cataloguePromise;
}

/**
 * Saves of the bag run one after another, in the order they were made, and every local change
 * bumps `cartVersion`. A read from the server (opening the bag) waits for pending saves and is
 * dropped if the bag changed meanwhile, so it never shows a bag from before the latest change.
 */
let cartSaves: Promise<unknown> = Promise.resolve();
let cartVersion = 0;

/** Server persistence is best-effort: a failure never blocks the local cart. */
function saveCart(url: string, init: RequestInit) {
  cartVersion += 1;
  cartSaves = cartSaves.then(() => api(url, init));
  return cartSaves;
}

function syncCart(body: Record<string, unknown>) {
  return saveCart('/api/cart', { method: 'POST', body: JSON.stringify(body) });
}

/** No-op storage used while rendering on the server. */
const memoryStorage: Storage = {
  length: 0,
  clear: () => {},
  getItem: () => null,
  key: () => null,
  removeItem: () => {},
  setItem: () => {},
};

export const useStore = create<StoreState>()(
  persist(
    (set, get) => ({
      cart: [],
      legacyCart: [],
      products: [],
      isLoading: false,
      wishlist: [],

      addToCart: (product, variant, quantity = 1) => {
        const { cart } = get();
        const existing = cart.find((item) => item.variant.id === variant.id);
        const current = existing?.quantity ?? 0;
        const limit = Math.min(Math.max(variant.stock, 0), MAX_QUANTITY_PER_LINE);
        const next = Math.min(current + Math.max(quantity, 0), limit);
        if (next <= current) return 0;

        set({
          cart: existing
            ? cart.map((item) =>
                item.variant.id === variant.id ? { product, variant, quantity: next } : item
              )
            : [...cart, { product, variant, quantity: next }],
        });

        // Absolute, so the server copy cannot drift from the local one.
        void syncCart({ variant_id: variant.id, quantity: next, mode: 'set' });
        return next - current;
      },

      refreshCart: async (signedIn) => {
        if (signedIn) return get().fetchCart();
        try {
          const response = await fetch('/api/catalogue', { cache: 'no-store' });
          if (!response.ok) return;
          const { products } = (await response.json()) as { products: Product[] };
          const current = new Map(
            products.flatMap((product) =>
              product.variants.map((variant) => [variant.id, { product, variant }] as const)
            )
          );
          set({
            cart: get().cart.map((item) => {
              const fresh = current.get(item.variant.id);
              // A variant no longer on sale stays visible, marked unavailable (stock 0).
              return fresh
                ? { ...item, ...fresh }
                : { ...item, variant: { ...item.variant, stock: 0 } };
            }),
          });
        } catch {
          /* Keep the bag as it is; checkout re-prices everything on the server anyway. */
        }
      },

      removeFromCart: async (variantId) => {
        set({ cart: get().cart.filter((item) => item.variant.id !== variantId) });
        void saveCart(`/api/cart?variant_id=${encodeURIComponent(variantId)}`, {
          method: 'DELETE',
        });
      },

      updateQuantity: async (variantId, quantity) => {
        set({
          cart: get().cart.map((item) =>
            item.variant.id === variantId ? { ...item, quantity } : item
          ),
        });

        // Absolute, so the server copy cannot drift from the local one.
        void syncCart({ variant_id: variantId, quantity, mode: 'set' });
      },

      clearCart: async () => {
        set({ cart: [] });
        void saveCart('/api/cart', { method: 'DELETE' });
      },

      fetchProducts: async (categoryId) => {
        set({ isLoading: true });
        try {
          const { products } = await fetchCatalogue();
          const all = products ?? [];
          set({
            products: categoryId
              ? all.filter((product) => product.category_id === categoryId)
              : all,
            isLoading: false,
          });
        } catch {
          set({ isLoading: false });
        }
      },

      addToWishlist: async (productId) => {
        const result = await api<{ wishlist: WishlistItem[] }>('/api/wishlist', {
          method: 'POST',
          body: JSON.stringify({ product_id: productId }),
        });

        if (!result) throw new Error('Sign in to save products to your wishlist');
        set({ wishlist: result.wishlist });
      },

      removeFromWishlist: async (productId) => {
        const result = await api<{ wishlist: WishlistItem[] }>(
          `/api/wishlist?product_id=${encodeURIComponent(productId)}`,
          { method: 'DELETE' }
        );

        if (!result) throw new Error('Sign in to manage your wishlist');
        set({ wishlist: result.wishlist });
      },

      fetchWishlist: async () => {
        set({ isLoading: true });
        const result = await api<{ wishlist: WishlistItem[] }>('/api/wishlist');
        set({ wishlist: result?.wishlist ?? [], isLoading: false });
      },

      fetchCart: async () => {
        // Wait until every save made so far, including any made while waiting, has finished.
        let version: number;
        do {
          version = cartVersion;
          await cartSaves;
        } while (version !== cartVersion);
        const result = await api<{ cart: CartItem[] }>('/api/cart');
        if (result && version === cartVersion) set({ cart: result.cart });
      },

      // On sign-in: the guest bag joins the saved one, then the merged bag is adopted.
      mergeCartWithServer: async () => {
        const items = get().cart.map((item) => ({
          variant_id: item.variant.id,
          quantity: item.quantity,
        }));
        const result = await api<{ cart: CartItem[] }>('/api/cart', {
          method: 'POST',
          body: JSON.stringify({ mode: 'merge', items }),
        });
        if (result) set({ cart: result.cart });
      },

      // A bag saved before variants: each line becomes its product's single variant, if it has one.
      adoptLegacyCart: async () => {
        const legacy = get().legacyCart;
        if (legacy.length === 0) return;
        set({ legacyCart: [] });
        try {
          const { products } = await fetchCatalogue();
          const adopted = legacy.flatMap((line) => {
            const product = products.find((candidate) => candidate.id === line.productId);
            const variant = product && defaultVariant(product);
            return product && variant ? [{ product, variant, quantity: line.quantity }] : [];
          });
          set({ cart: [...get().cart, ...adopted] });
        } catch {
          /* catalogue unavailable: the old lines are dropped rather than kept half-formed */
        }
      },

      // On sign-out: nothing of the previous shopper stays on this device.
      resetLocal: () => set({ cart: [], wishlist: [] }),

      getCartTotal: () =>
        get().cart.reduce((total, item) => total + item.variant.price * item.quantity, 0),
    }),
    {
      name: 'store-cart',
      version: 2,
      migrate: (persisted, version) => {
        const state = persisted as { cart?: { product?: Product; quantity?: number }[] };
        if (version >= 2) return persisted as StoreState;
        const legacyCart = (state.cart ?? []).flatMap((item) =>
          item.product?.id && item.quantity
            ? [{ productId: item.product.id, quantity: item.quantity }]
            : []
        );
        return { cart: [], legacyCart } as unknown as StoreState;
      },
      onRehydrateStorage: () => (state) => {
        void state?.adoptLegacyCart();
      },
      // Persist only in the browser (Node can expose a stub localStorage).
      storage: createJSONStorage(() =>
        typeof window !== 'undefined' ? window.localStorage : memoryStorage
      ),
      partialize: (state) => ({
        cart: state.cart,
        legacyCart: state.legacyCart,
      }),
    }
  )
);
