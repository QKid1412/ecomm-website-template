import { Breadcrumb, type Crumb } from '@/app/components/ui/breadcrumb';
import { cn } from '@/app/lib/utils';

interface PageHeaderProps {
  eyebrow?: string;
  title: string;
  description?: string;
  meta?: string;
  breadcrumbs?: Crumb[];
  className?: string;
}

/**
 * Shared masthead for every non-home page, so collection, account and editorial
 * pages all open on the same rhythm.
 */
export function PageHeader({
  eyebrow,
  title,
  description,
  meta,
  breadcrumbs,
  className,
}: PageHeaderProps) {
  return (
    <header className={cn('border-b border-border', className)}>
      <div className="container-editorial py-12 sm:py-16 lg:py-20">
        {breadcrumbs && breadcrumbs.length > 0 ? (
          <Breadcrumb items={breadcrumbs} className="mb-8" />
        ) : null}

        <div className="grid gap-6 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-7">
            {eyebrow ? <p className="eyebrow mb-4">{eyebrow}</p> : null}
            <h1 className="text-h1">{title}</h1>
          </div>

          {description || meta ? (
            <div className="lg:col-span-5 lg:pb-1">
              {description ? (
                <p className="max-w-prose text-body-lg text-muted-foreground">{description}</p>
              ) : null}
              {meta ? <p className="mt-4 text-caption text-muted-foreground">{meta}</p> : null}
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}
