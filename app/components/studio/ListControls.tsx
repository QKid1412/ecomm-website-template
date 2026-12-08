import Link from 'next/link';

import { cn } from '@/app/lib/utils';

/** A headline number with its definition; a link when it opens a filtered list. */
export function StudioFigure({
  label,
  value,
  hint,
  href,
}: {
  label: string;
  value: string | number;
  hint: string;
  href?: string;
}) {
  const body = (
    <>
      <p className="text-caption text-muted-foreground">{label}</p>
      <p className="mt-2 font-serif text-h2 tabular-nums">{value}</p>
      <p className="mt-1 text-caption text-muted-foreground">{hint}</p>
    </>
  );
  return href ? (
    <Link
      href={href}
      className="block border border-border bg-background p-4 hover:border-foreground"
    >
      {body}
    </Link>
  ) : (
    <div className="border border-border bg-background p-4">{body}</div>
  );
}

/** A column header that sorts the list; a second click reverses the direction. */
export function SortHeader({
  label,
  active,
  dir,
  href,
  align = 'text-left',
}: {
  label: string;
  active: boolean;
  dir: 'asc' | 'desc';
  /** The list sorted by this column, given the direction it should go next. */
  href: (dir: 'asc' | 'desc') => string;
  align?: string;
}) {
  return (
    <th
      scope="col"
      aria-sort={active ? (dir === 'asc' ? 'ascending' : 'descending') : undefined}
      className={cn('px-3 py-2.5 text-caption font-medium text-muted-foreground', align)}
    >
      <Link href={href(active && dir === 'asc' ? 'desc' : 'asc')} className="hover:text-foreground">
        {label}
        {active ? (dir === 'asc' ? ' ↑' : ' ↓') : ''}
      </Link>
    </th>
  );
}

/** A plain header cell in the same style as SortHeader. */
export function ColumnHeader({
  children,
  align = 'text-left',
}: {
  children: React.ReactNode;
  align?: string;
}) {
  return (
    <th
      scope="col"
      className={cn('px-3 py-2.5 text-caption font-medium text-muted-foreground', align)}
    >
      {children}
    </th>
  );
}

/** Previous / next for a paged list; nothing when everything fits on one page. */
export function Pagination({
  page,
  pages,
  href,
}: {
  page: number;
  pages: number;
  href: (page: number) => string;
}) {
  if (pages <= 1) return null;
  return (
    <nav aria-label="Pages" className="mt-4 flex items-center justify-between text-body-sm">
      <span className="text-muted-foreground">
        Page {page} of {pages}
      </span>
      <div className="flex gap-2">
        {page > 1 ? (
          <Link className="border border-border bg-background px-3 py-1.5" href={href(page - 1)}>
            Previous
          </Link>
        ) : null}
        {page < pages ? (
          <Link className="border border-border bg-background px-3 py-1.5" href={href(page + 1)}>
            Next
          </Link>
        ) : null}
      </div>
    </nav>
  );
}
