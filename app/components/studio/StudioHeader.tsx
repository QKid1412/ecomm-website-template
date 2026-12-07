import { Breadcrumb, type Crumb } from '@/app/components/ui/breadcrumb';

/** Page title row for the studio: breadcrumbs, title, a line of context and the main actions. */
export function StudioHeader({
  title,
  description,
  breadcrumbs,
  actions,
}: {
  title: string;
  description?: string;
  breadcrumbs?: Crumb[];
  actions?: React.ReactNode;
}) {
  return (
    <header className="mb-6 border-b border-border pb-5">
      {breadcrumbs ? <Breadcrumb items={breadcrumbs} className="mb-3" /> : null}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-serif text-h2">{title}</h1>
          {description ? (
            <p className="mt-1 max-w-measure text-body-sm text-muted-foreground">{description}</p>
          ) : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-3">{actions}</div> : null}
      </div>
    </header>
  );
}

const STATUS_STYLES: Record<string, string> = {
  active: 'border-success/40 text-success',
  draft: 'border-border text-muted-foreground',
  archived: 'border-destructive/30 text-destructive',
};

/** A product's lifecycle state, in words and a hairline (not colour alone). */
export function ProductStatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex border px-2 py-0.5 text-label font-medium uppercase ${STATUS_STYLES[status] ?? STATUS_STYLES.draft}`}
    >
      {status}
    </span>
  );
}
