import type { TextItem } from '@/app/lib/settings';

/** A quiet strip of up to three promises: hairline rules, no icons, no cards. */
export function Promises({ promises }: { promises: TextItem[] }) {
  if (promises.length === 0) return null;
  const columns = ['', 'sm:grid-cols-2', 'sm:grid-cols-3'][promises.length - 1];
  return (
    <section className="section-bottom">
      <div className="container-editorial">
        <div className={`grid gap-px border-t border-border bg-border ${columns}`}>
          {promises.map((promise) => (
            <div key={promise.title} className="bg-background px-0 py-8 sm:px-6 sm:py-10">
              <h3 className="font-serif text-h4">{promise.title}</h3>
              {promise.text ? (
                <p className="mt-3 max-w-[38ch] text-body text-muted-foreground">{promise.text}</p>
              ) : null}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
