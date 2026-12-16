import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';

import { useStore } from '../../app/lib/store';
import type { Product, ProductVariant } from '../../app/lib/types';

// A signed-in shopper's bag: local changes are saved to /api/cart in the background, and opening
// the bag re-reads it from the server. The read must never undo a change still being saved.

const variant = { id: 'v1', price: 149.99, stock: 5 } as unknown as ProductVariant;
const product = {
  id: 'p1',
  name: 'Layered Pearl Necklace',
  variants: [variant],
} as unknown as Product;

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** A fake /api/cart whose saves are slow and whose reads are fast. */
function fakeServer({ writeDelay = 0 as number | (() => number), readDelay = 0 } = {}) {
  const writeWait = () => (typeof writeDelay === 'function' ? writeDelay() : writeDelay);
  const saved = new Map<string, number>();
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    if (method === 'POST') {
      const body = JSON.parse(String(init?.body)) as { variant_id: string; quantity: number };
      await delay(writeWait());
      saved.set(body.variant_id, body.quantity);
    } else if (method === 'DELETE') {
      await delay(writeWait());
      const id = new URL(url, 'http://localhost').searchParams.get('variant_id');
      if (id) saved.delete(id);
      else saved.clear();
    }
    const snapshot = [...saved].map(([, quantity]) => ({ product, variant, quantity }));
    if (method === 'GET') await delay(readDelay);
    return new Response(JSON.stringify({ cart: snapshot }), { status: 200 });
  }) as typeof fetch;
  return saved;
}

describe('bag sync with the server', () => {
  beforeEach(() => useStore.setState({ cart: [] }));

  it('shows a quick-added product when the bag opens before the save finishes', async () => {
    fakeServer({ writeDelay: 30 });
    useStore.getState().addToCart(product, variant);
    await useStore.getState().fetchCart();
    assert.deepEqual(
      useStore.getState().cart.map((item) => [item.variant.id, item.quantity]),
      [['v1', 1]]
    );
  });

  it('ignores a read that a newer local change overtook', async () => {
    const saved = fakeServer({ readDelay: 30 });
    saved.set('v1', 1);
    useStore.setState({ cart: [{ product, variant, quantity: 1 }] });
    const reading = useStore.getState().fetchCart();
    await useStore.getState().updateQuantity('v1', 3);
    await reading;
    assert.equal(useStore.getState().cart[0]?.quantity, 3);
  });

  it('saves changes in the order they were made', async () => {
    // Each save is quicker than the one before, so unordered saves would land in reverse.
    let wait = 40;
    const saved = fakeServer({ writeDelay: () => (wait -= 15) });
    useStore.getState().addToCart(product, variant);
    await useStore.getState().updateQuantity('v1', 4);
    await useStore.getState().removeFromCart('v1');
    await useStore.getState().fetchCart();
    assert.equal(saved.size, 0);
    assert.deepEqual(useStore.getState().cart, []);
  });
});
