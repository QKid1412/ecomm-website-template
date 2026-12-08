import { SectionHeading } from '@/app/components/ui/section-heading';
import type { StoreSettings } from '@/app/lib/settings';
import { cn } from '@/app/lib/utils';

/** Up to six short quotes from customers, written in the studio. */
export function Testimonials({ block }: { block: StoreSettings['home']['testimonials'] }) {
  if (block.items.length === 0) return null;
  return (
    <section className="section border-y border-border bg-surface-muted">
      <div className="container-editorial">
        {block.title ? (
          <SectionHeading eyebrow={block.eyebrow || undefined} title={block.title} />
        ) : null}
        <ul
          className={cn(
            'grid gap-px bg-border',
            block.title && 'mt-12 sm:mt-16',
            block.items.length > 1 && 'md:grid-cols-2',
            block.items.length > 2 && 'lg:grid-cols-3'
          )}
        >
          {block.items.map((item, index) => (
            <li key={index} className="bg-surface-muted py-8 sm:p-8">
              <figure>
                <blockquote className="font-serif text-h4 font-light leading-snug">
                  &ldquo;{item.quote}&rdquo;
                </blockquote>
                <figcaption className="mt-5 text-body-sm">
                  <span className="font-medium">{item.name}</span>
                  {item.detail ? (
                    <span className="block text-caption text-muted-foreground">{item.detail}</span>
                  ) : null}
                </figcaption>
              </figure>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
