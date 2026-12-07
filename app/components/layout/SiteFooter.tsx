'use client';

import Link from 'next/link';

import { useSettings } from '@/app/components/SettingsProvider';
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

  return (
    <footer className="mt-auto border-t border-border bg-surface-muted">
      <div className="container-editorial">
        <div className="grid gap-14 py-section lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-20">
          <Newsletter />

          <div className="grid grid-cols-2 gap-x-8 gap-y-10 sm:grid-cols-3">
            {columns.map((column) => (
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
          <Wordmark size="sm" />

          <p className="text-caption text-muted-foreground">
            &copy; {new Date().getFullYear()} {settings.name}.
            {settings.footerNote ? ` ${settings.footerNote}` : null}
          </p>
        </div>
      </div>
    </footer>
  );
}
