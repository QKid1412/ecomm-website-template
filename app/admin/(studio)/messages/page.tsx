import Link from 'next/link';

import { Pagination } from '@/app/components/studio/ListControls';
import { MessageToggle } from '@/app/components/studio/MessageToggle';
import { StudioHeader } from '@/app/components/studio/StudioHeader';
import { getSettings } from '@/app/db/queries/settings';
import { listContactMessages, type MessageFilter } from '@/app/db/queries/studio-messages';
import { requireAdminPage } from '@/app/lib/auth/server';
import { formatDateTime, pluralize } from '@/app/lib/format';
import { listHref, pageParam, searchParam, type Search } from '@/app/lib/studio/list-query';
import { cn } from '@/app/lib/utils';

export const metadata = { title: 'Messages' };

const PAGE_SIZE = 20;

/** The contact form stores text HTML-escaped; React escapes on output, so decode it for display. */
const decode = (value: string) =>
  value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&amp;/g, '&');
const FILTERS: { key: MessageFilter; label: string }[] = [
  { key: 'open', label: 'Open' },
  { key: 'handled', label: 'Handled' },
  { key: 'all', label: 'All' },
  { key: 'newsletter', label: 'Newsletter' },
];
const isFilter = (value: string): value is MessageFilter =>
  FILTERS.some((filter) => filter.key === value);

export default async function MessagesPage({ searchParams }: { searchParams: Promise<Search> }) {
  await requireAdminPage('/admin/messages');
  const search = await searchParams;
  const requested = searchParam(search, 'show');
  const filter: MessageFilter = isFilter(requested) ? requested : 'open';
  const page = pageParam(search);
  const [{ items, total, counts }, { name: storeName }] = await Promise.all([
    listContactMessages({ filter, page, pageSize: PAGE_SIZE }),
    getSettings(),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const count = { ...counts, all: counts.open + counts.handled };
  const signups = filter === 'newsletter';

  return (
    <>
      <StudioHeader
        title="Messages"
        description={`What customers sent through the contact form. Reply by email, then mark it handled. ${pluralize(counts.open, 'message')} open. Newsletter sign-ups are listed separately.`}
        breadcrumbs={[{ label: 'Studio', href: '/admin' }, { label: 'Messages' }]}
      />

      <nav aria-label="Message status" className="mb-4 flex flex-wrap gap-x-6 gap-y-2">
        {FILTERS.map((tab) => {
          const active = filter === tab.key;
          return (
            <Link
              key={tab.key}
              href={listHref('/admin/messages', { show: tab.key === 'open' ? undefined : tab.key })}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'inline-flex min-h-11 items-center gap-1.5 text-nav font-medium uppercase transition-colors duration-base',
                active
                  ? 'text-foreground underline underline-offset-8'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {tab.label}
              <span className="text-caption tabular-nums text-muted-foreground">
                {count[tab.key]}
              </span>
            </Link>
          );
        })}
      </nav>

      {items.length === 0 ? (
        <p className="border border-border bg-background p-6 text-body-sm text-muted-foreground">
          {filter === 'open'
            ? 'No messages waiting. All caught up.'
            : signups
              ? 'No newsletter sign-ups yet.'
              : 'No messages here yet.'}
        </p>
      ) : signups ? (
        <ul className="divide-y divide-border border border-border bg-background">
          {items.map((signup) => (
            <li
              key={signup.id}
              className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3 text-body-sm"
            >
              <span className="break-all">{signup.email}</span>
              <span className="text-caption text-muted-foreground">
                {formatDateTime(signup.createdAt)}
                {signup.hasAccount ? ' · has an account' : ''}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="space-y-3">
          {items.map((message) => (
            <li key={message.id} className="border border-border bg-background p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium">
                    {decode(message.name)}
                    {message.handled ? (
                      <span className="ml-2 rounded-sm bg-muted px-1.5 py-0.5 text-caption font-normal text-muted-foreground">
                        Handled
                      </span>
                    ) : null}
                  </p>
                  <p className="break-all text-caption text-muted-foreground">
                    <a
                      href={`mailto:${message.email}?subject=${encodeURIComponent(`Re: your message to ${storeName}`)}`}
                      className="link-underline"
                    >
                      {message.email}
                    </a>
                    {' · '}
                    {formatDateTime(message.createdAt)}
                    {message.hasAccount ? ' · has an account' : ''}
                  </p>
                </div>
                <MessageToggle messageId={message.id} handled={message.handled} />
              </div>
              <p className="mt-3 whitespace-pre-line break-words text-body-sm">
                {decode(message.message)}
              </p>
            </li>
          ))}
        </ul>
      )}

      <Pagination
        page={page}
        pages={pages}
        href={(target) =>
          listHref('/admin/messages', {
            show: filter === 'open' ? undefined : filter,
            page: target,
          })
        }
      />
    </>
  );
}
