import { formatDateTime } from '@/app/lib/format';

interface Event {
  id: string;
  actor: string;
  action: string;
  changes: Record<string, unknown>;
  reason: string | null;
  createdAt: string;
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
};

/** One readable line per change: what changed, before → after. */
function summary(event: Event): string {
  const { changes } = event;
  const stock = changes.stock as [number, number] | undefined;
  if (stock) return `${stock[0]} → ${stock[1]}${event.reason ? ` · ${event.reason}` : ''}`;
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
export function ActivityList({ events }: { events: Event[] }) {
  if (events.length === 0) {
    return <p className="py-6 text-body-sm text-muted-foreground">Nothing recorded yet.</p>;
  }
  return (
    <ul className="divide-y divide-border">
      {events.map((event) => (
        <li key={event.id} className="py-3 text-body-sm">
          <p>
            <span className="font-medium">{event.actor || 'An administrator'}</span>{' '}
            {ACTIONS[event.action] ?? event.action}
          </p>
          <p className="mt-0.5 text-caption text-muted-foreground">
            {formatDateTime(event.createdAt)} · {summary(event)}
          </p>
        </li>
      ))}
    </ul>
  );
}
