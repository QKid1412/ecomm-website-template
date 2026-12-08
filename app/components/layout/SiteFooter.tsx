'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { useSettings } from '@/app/components/SettingsProvider';
import { policyPages, SOCIAL_NETWORKS, type SocialNetwork } from '@/app/lib/settings';
import { Newsletter } from './Newsletter';
import { Wordmark } from './Wordmark';

const columns = [
  {
    title: 'Shop',
    links: [
      { label: 'All products', href: '/shop' },
      { label: 'Collections', href: '/collections' },
      { label: 'Wishlist', href: '/wishlist' },
    ],
  },
  {
    title: 'About',
    links: [
      { label: 'About us', href: '/about' },
      { label: 'Contact', href: '/contact' },
    ],
  },
  {
    title: 'Account',
    links: [
      { label: 'Your account', href: '/account' },
      { label: 'Orders', href: '/orders' },
      { label: 'Preferences', href: '/settings' },
    ],
  },
];

export function SiteFooter() {
  const settings = useSettings();
  const pathname = usePathname();
  const policies = policyPages(settings);
  const social = (Object.keys(SOCIAL_NETWORKS) as SocialNetwork[]).filter(
    (network) => settings.social[network]
  );
  // On the home page, a newsletter section there replaces the footer's form.
  const homeHasNewsletter =
    pathname === '/' &&
    settings.home.sections.some((section) => section.type === 'newsletter' && section.enabled);
  const showNewsletter = settings.newsletter.inFooter && !homeHasNewsletter;
  const allColumns = policies.length
    ? [
        ...columns,
        {
          title: 'Policies',
          links: policies.map((policy) => ({
            label: policy.title,
            href: `/policies/${policy.slug}`,
          })),
        },
      ]
    : columns;

  return (
    <footer className="mt-auto border-t border-border bg-surface-muted">
      <div className="container-editorial">
        <div
          className={
            showNewsletter
              ? 'grid gap-14 py-section lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-20'
              : 'py-section'
          }
        >
          {showNewsletter ? <Newsletter /> : null}

          <div
            className={
              allColumns.length > 3
                ? 'grid grid-cols-2 gap-x-8 gap-y-10 sm:grid-cols-4'
                : 'grid grid-cols-2 gap-x-8 gap-y-10 sm:grid-cols-3'
            }
          >
            {allColumns.map((column) => (
              <nav key={column.title} aria-label={column.title}>
                <p className="eyebrow mb-5">{column.title}</p>
                <ul className="space-y-3">
                  {column.links.map((link) => (
                    <li key={link.href}>
                      <Link
                        href={link.href}
                        className="link-underline text-body-sm text-muted-foreground hover:text-foreground"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>
        </div>

        <div className="rule" />

        <div className="flex flex-col gap-6 py-8 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <Wordmark size="sm" />
            {social.length ? (
              <ul className="flex flex-wrap gap-x-4 gap-y-2" aria-label="Follow us">
                {social.map((network) => (
                  <li key={network}>
                    <a
                      href={settings.social[network]}
                      rel="noopener noreferrer me"
                      target="_blank"
                      className="link-underline text-caption text-muted-foreground hover:text-foreground"
                    >
                      {SOCIAL_NETWORKS[network]}
                    </a>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>

          <p className="text-caption text-muted-foreground">
            &copy; {new Date().getFullYear()} {settings.name}.
            {settings.footerNote ? ` ${settings.footerNote}` : null}
          </p>
        </div>
      </div>
    </footer>
  );
}
