import Link from 'next/link';

import { formatDateTime, formatPrice } from '@/app/lib/format';

interface Event {
  id: string;
  actor: string;
  action: string;
  changes: Record<string, unknown>;
  reason: string | null;
  createdAt: string;
  /** Set where the feed mixes entities (the overview): what the event is about, linked. */
  subject?: { label: string; href: string | null } | null;
}

const ACTIONS: Record<string, string> = {
  'product.create': 'created a product',
  'product.update': 'edited a product',
  'product.publish': 'put a product on sale',
  'product.archive': 'archived a product',
  'product.delete': 'deleted a product',
  'inventory.add': 'added stock',
  'inventory.remove': 'removed stock',
  'image.add': 'added an image',
  'image.replace': 'replaced an image',
  'image.remove': 'removed an image',
  'image.arrange': 'rearranged images',
  'category.create': 'created a collection',
  'category.update': 'edited a collection',
  'category.reorder': 'reordered collections',
  'category.delete': 'deleted a collection',
  'category.image': 'set a collection image',
  'category.image_remove': 'removed a collection image',
  'order.ship': 'marked an order shipped',
  'order.deliver': 'marked an order delivered',
  'order.cancel': 'cancelled an order',
  'order.refund': 'recorded a refund',
  'review.delete': 'deleted a review',
  'order.return': 'refunded a shipped order',
  'order.partial_refund': 'partly refunded an order in Stripe',
  'order.tracking': 'updated the tracking',
  'order.note': 'added a note',
  'contact.handled': 'marked a message handled',
  'contact.reopened': 'reopened a message',
  'discount.create': 'created a discount',
  'discount.update': 'edited a discount',
  'settings.update': 'changed the store settings',
  'media.delete': 'deleted an unused image',
  'catalogue.sample': 'loaded the sample catalogue',
  'owner.claim': 'became the store’s administrator with the setup code',
  'team.add': 'added an administrator',
  'team.remove': 'removed an administrator',
  'media.sweep': 'removed unused images',
};

/** Who did it: an administrator, or Stripe (refunds made in its dashboard). */
const actorName = (actor: string) => (actor === 'stripe' ? 'Stripe' : actor || 'An administrator');

/** One readable line per change: what changed, before → after. */
function summary(event: Event): string {
  const { changes } = event;
  const reason = event.reason ? ` · ${event.reason}` : '';
  const stock = changes.stock as [number, number] | undefined;
  if (stock) return `${stock[0]} → ${stock[1]}${reason}`;
  if (event.action.startsWith('order.')) {
    const status = changes.status as [string, string] | undefined;
    const tracking = changes.tracking_number
      ? `${changes.carrier ? `${changes.carrier} ` : ''}${changes.tracking_number}`
      : '';
    return [
      status ? `${status[0]} → ${status[1]}` : '',
      tracking,
      changes.notified === false ? 'customer not emailed' : '',
      typeof changes.amount === 'number' ? formatPrice(changes.amount) : '',
      typeof changes.note === 'string' ? changes.note : '',
      event.reason ?? '',
    ]
      .filter(Boolean)
      .join(' · ');
  }
  if (event.action === 'settings.update' && Array.isArray(changes.sections)) {
    return `changed ${changes.sections.join(', ')}`;
  }
  if (event.action.startsWith('discount.')) {
    const active = changes.isActive as [boolean, boolean] | boolean | undefined;
    const fields = Object.keys(changes).filter((key) => key !== 'isActive');
    return [
      typeof changes.code === 'string' ? changes.code : '',
      Array.isArray(active) ? (active[1] ? 'switched on' : 'switched off') : '',
      event.action === 'discount.update' && fields.length ? `changed ${fields.join(', ')}` : '',
    ]
      .filter(Boolean)
      .join(' · ');
  }
  const name = (changes.name as string | [string, string] | undefined) ?? '';
  const fields = Object.keys(changes).filter((key) => key !== 'name');
  const named = Array.isArray(name) ? `${name[0]} → ${name[1]}` : name;
  return [
    named,
    event.action === 'product.update' && fields.length ? `changed ${fields.join(', ')}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

/** The activity log, newest first. */
export function ActivityList({
  events,
  empty = 'Nothing recorded yet.',
}: {
  events: Event[];
  empty?: string;
}) {
  if (events.length === 0) {
    return <p className="py-6 text-body-sm text-muted-foreground">{empty}</p>;
  }
  return (
    <ul className="divide-y divide-border">
      {events.map((event) => (
        <li key={event.id} className="py-3 text-body-sm">
          <p>
            <span className="font-medium">{actorName(event.actor)}</span>{' '}
            {ACTIONS[event.action] ?? event.action}
            {event.subject ? (
              <>
                {' · '}
                {event.subject.href ? (
                  <Link href={event.subject.href} className="link-underline">
                    {event.subject.label}
                  </Link>
                ) : (
                  event.subject.label
                )}
              </>
            ) : null}
          </p>
          <p className="mt-0.5 whitespace-pre-line break-words text-caption text-muted-foreground">
            {formatDateTime(event.createdAt)} · {summary(event)}
          </p>
        </li>
      ))}
    </ul>
  );
}
