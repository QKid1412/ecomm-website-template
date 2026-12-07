'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';

import { StudioHeader } from '@/app/components/studio/StudioHeader';
import { OrderStatus } from '@/app/components/orders/OrderStatus';
import { EmptyState, Skeleton } from '@/app/components/ui/states';
import { formatDate, formatPrice, pluralize } from '@/app/lib/format';
import { NEXT_STATUSES, ORDER_STATUSES, type OrderStatus as Status } from '@/app/lib/order-status';
import { cn } from '@/app/lib/utils';

interface AdminOrder {
  id: string;
  created_at: string;
  status: Status;
  total: number;
  discount: { code: string; amount: number } | null;
  shipping_address: Partial<
    Record<'fullName' | 'email' | 'address' | 'city' | 'state' | 'postalCode' | 'country', string>
  >;
  items: { product: { name: string }; variant: string; quantity: number }[];
  payment_info: { refund_id?: string };
}

const ACTIONS: Partial<Record<Status, { label: string; confirm?: string }>> = {
  shipped: { label: 'Mark shipped' },
  delivered: { label: 'Mark delivered' },
  cancelled: {
    label: 'Cancel & refund',
    confirm: 'Cancel this order, refund the payment in full and return its products to stock?',
  },
};

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: 'no-store', ...init });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error((data as { error?: string }).error ?? 'Request failed');
  return data as T;
}

export default function AdminOrdersPage() {
  const [filter, setFilter] = useState<Status | null>('processing');
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [denied, setDenied] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const query = filter ? `?status=${filter}` : '';
      setOrders((await request<{ orders: AdminOrder[] }>(`/api/admin/orders${query}`)).orders);
      setDenied(null);
    } catch (error) {
      setDenied((error as Error).message);
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    load();
  }, [load]);

  const move = async (order: AdminOrder, status: Status, ask = true) => {
    const confirm = ACTIONS[status]?.confirm;
    if (ask && confirm && !window.confirm(confirm)) return;
    setBusy(order.id);
    try {
      await request(`/api/admin/orders/${order.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      toast.success(`Order ${order.id.slice(0, 8)} ${status}`);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(null);
      load();
    }
  };

  return (
    <>
      <StudioHeader
        title="Orders"
        description={`Ship, deliver or cancel. Cancelling refunds the payment in full and restocks the products.${
          !loading && !denied ? ` ${pluralize(orders.length, 'order')}.` : ''
        }`}
        breadcrumbs={[{ label: 'Studio', href: '/admin' }, { label: 'Orders' }]}
      />

      <div className="border border-border bg-background p-4">
        {denied ? (
          <EmptyState
            eyebrow="Not permitted"
            title="You cannot manage orders"
            description={denied}
            action={{ href: '/account', label: 'Back to account' }}
          />
        ) : (
          <>
            <div role="tablist" className="mb-8 flex flex-wrap gap-x-6 gap-y-3">
              {[null, ...ORDER_STATUSES].map((status) => (
                <button
                  key={status ?? 'all'}
                  type="button"
                  role="tab"
                  aria-selected={filter === status}
                  onClick={() => setFilter(status)}
                  className={cn(
                    'text-nav font-medium uppercase transition-colors duration-base',
                    filter === status
                      ? 'text-foreground underline underline-offset-8'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  {status ?? 'All'}
                </button>
              ))}
            </div>

            {loading ? (
              <div className="space-y-3">
                {Array.from({ length: 4 }).map((_, index) => (
                  <Skeleton key={index} className="h-20 w-full" />
                ))}
              </div>
            ) : orders.length === 0 ? (
              <p className="text-body text-muted-foreground">No orders here.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[52rem] border-collapse">
                  <thead>
                    <tr className="border-y border-border">
                      <th className="py-4 pr-4 text-left eyebrow">Order</th>
                      <th className="py-4 pr-4 text-left eyebrow">Ship to</th>
                      <th className="py-4 pr-4 text-left eyebrow">Products</th>
                      <th className="py-4 pr-4 text-left eyebrow">Status</th>
                      <th className="py-4 pr-4 text-right eyebrow">Total</th>
                      <th className="py-4 text-right eyebrow">
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {orders.map((order) => {
                      const to = order.shipping_address;
                      return (
                        <tr key={order.id} className="border-b border-border align-top">
                          <td className="py-5 pr-4 text-body-sm">
                            {order.id.slice(0, 8)}
                            <span className="block text-caption text-muted-foreground">
                              {formatDate(order.created_at)}
                            </span>
                          </td>
                          <td className="py-5 pr-4 text-body-sm">
                            {to.fullName}
                            <span className="block text-caption text-muted-foreground">
                              {to.email}
                              <br />
                              {[to.address, to.city, to.state, to.postalCode, to.country]
                                .filter(Boolean)
                                .join(', ')}
                            </span>
                          </td>
                          <td className="py-5 pr-4 text-body-sm">
                            {order.items.map((item, index) => (
                              <span key={index} className="block">
                                {item.quantity} × {item.product.name}
                                {item.variant ? ` (${item.variant})` : ''}
                              </span>
                            ))}
                          </td>
                          <td className="py-5 pr-4">
                            <OrderStatus status={order.status} />
                          </td>
                          <td className="py-5 pr-4 text-right text-price tabular-nums">
                            {formatPrice(order.total)}
                            {order.discount ? (
                              <span className="block text-caption text-muted-foreground">
                                {order.discount.code} −{formatPrice(order.discount.amount)}
                              </span>
                            ) : null}
                          </td>
                          <td className="py-5 text-right">
                            <div className="flex flex-col items-end gap-2">
                              {NEXT_STATUSES[order.status]?.map((status) => (
                                <button
                                  key={status}
                                  type="button"
                                  disabled={busy === order.id}
                                  onClick={() => move(order, status)}
                                  className={cn(
                                    'link-underline text-caption disabled:opacity-40',
                                    status === 'cancelled' && 'text-destructive'
                                  )}
                                >
                                  {ACTIONS[status]?.label}
                                </button>
                              ))}
                              {order.status === 'cancelled' && !order.payment_info?.refund_id ? (
                                <button
                                  type="button"
                                  disabled={busy === order.id}
                                  onClick={() => move(order, 'cancelled', false)}
                                  className="link-underline text-caption text-destructive disabled:opacity-40"
                                >
                                  Retry refund
                                </button>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}
