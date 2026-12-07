import Link from 'next/link';

import type { StoreSettings } from '@/app/lib/settings';

/** "How we work": numbered steps beside a short heading. Hidden when there are no steps. */
export function StorySection({ story }: { story: StoreSettings['story'] }) {
  if (story.steps.length === 0) return null;
  return (
    <section className="section border-y border-border bg-surface-muted">
      <div className="container-editorial">
        <div className="grid gap-12 lg:grid-cols-12 lg:gap-16">
          <div className="lg:col-span-5">
            {story.eyebrow ? <p className="eyebrow">{story.eyebrow}</p> : null}
            {story.title ? <h2 className="mt-5 text-h2">{story.title}</h2> : null}
            <Link
              href="/about"
              className="link-underline mt-8 inline-block text-nav font-medium uppercase"
            >
              Read our story
            </Link>
          </div>

          <ol className="grid gap-px bg-border sm:grid-cols-2 lg:col-span-7">
            {story.steps.map((step, index) => (
              <li key={`${index}-${step.title}`} className="bg-surface-muted py-6 sm:p-6">
                <p className="text-label font-medium text-muted-foreground tabular-nums">
                  {String(index + 1).padStart(2, '0')}
                </p>
                <h3 className="mt-3 font-serif text-h3">{step.title}</h3>
                {step.text ? (
                  <p className="mt-2 text-body text-muted-foreground">{step.text}</p>
                ) : null}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
