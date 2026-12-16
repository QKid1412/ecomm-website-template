'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Boxes,
  ExternalLink,
  FolderTree,
  Image as ImageIcon,
  LayoutGrid,
  Mail,
  Menu,
  Package,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Users,
  X,
} from 'lucide-react';

import { useSettings } from '@/app/components/SettingsProvider';

import { cn } from '@/app/lib/utils';

const NAV = [
  { href: '/admin', label: 'Overview', icon: LayoutGrid, exact: true },
  { href: '/admin/products', label: 'Products', icon: Package },
  { href: '/admin/inventory', label: 'Inventory', icon: Boxes },
  { href: '/admin/categories', label: 'Collections', icon: FolderTree },
  { href: '/admin/orders', label: 'Orders', icon: ShoppingBag },
  { href: '/admin/customers', label: 'Customers', icon: Users },
  { href: '/admin/discounts', label: 'Discounts', icon: Tag },
  { href: '/admin/messages', label: 'Messages', icon: Mail },
  { href: '/admin/media', label: 'Media', icon: ImageIcon },
  { href: '/admin/team', label: 'Team', icon: ShieldCheck },
  { href: '/admin/settings', label: 'Settings', icon: Settings },
];

/** The studio's frame: a sidebar on wide screens, a collapsible menu on small ones. */
export function StudioShell({ email, children }: { email: string; children: React.ReactNode }) {
  const { name } = useSettings();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  // Close the mobile menu on navigation.
  useEffect(() => setOpen(false), [pathname]);

  const nav = (
    <nav aria-label="Studio" className="flex flex-col gap-1">
      {NAV.map(({ href, label, icon: Icon, exact }) => {
        const active = exact ? pathname === href : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex items-center gap-3 px-3 py-2.5 text-body-sm transition-colors duration-fast',
              active
                ? 'bg-foreground text-background'
                : 'text-muted-foreground hover:bg-surface-muted hover:text-foreground'
            )}
          >
            <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
            {label}
          </Link>
        );
      })}
    </nav>
  );

  const footer = (
    <div className="space-y-3 border-t border-border pt-4 text-caption text-muted-foreground">
      <p className="truncate" title={email}>
        {email}
      </p>
      <Link href="/" className="inline-flex items-center gap-1.5 hover:text-foreground">
        View the shop <ExternalLink aria-hidden="true" className="h-3 w-3" />
      </Link>
    </div>
  );

  return (
    <div className="min-h-screen bg-surface-muted/40 lg:grid lg:grid-cols-[15rem_1fr]">
      <header className="sticky top-0 z-header flex items-center justify-between border-b border-border bg-background px-4 py-3 lg:hidden">
        <Link href="/admin" className="font-serif text-h4 uppercase tracking-[0.2em]">
          {name} <span className="text-caption tracking-normal text-muted-foreground">Studio</span>
        </Link>
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-controls="studio-menu"
          aria-label={open ? 'Close menu' : 'Open menu'}
          className="p-2"
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </header>
      {open ? (
        <div id="studio-menu" className="border-b border-border bg-background p-4 lg:hidden">
          {nav}
          <div className="mt-4">{footer}</div>
        </div>
      ) : null}

      <aside className="sticky top-0 hidden h-screen flex-col justify-between border-r border-border bg-background p-5 lg:flex">
        <div>
          <Link href="/admin" className="mb-8 block font-serif text-h4 uppercase tracking-[0.2em]">
            {name}
            <span className="block text-caption tracking-normal text-muted-foreground">Studio</span>
          </Link>
          {nav}
        </div>
        {footer}
      </aside>

      <main id="main" className="min-w-0 px-4 py-6 sm:px-8 sm:py-8">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
