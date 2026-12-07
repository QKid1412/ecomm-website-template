'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Menu, Search, ShoppingBag, User } from 'lucide-react';

import { useSettings } from '@/app/components/SettingsProvider';
import { useAuth } from '@/app/context/AuthContext';
import { useStore } from '@/app/lib/store';
import { useUIStore } from '@/app/lib/ui-store';
import { cn } from '@/app/lib/utils';
import { primaryNav } from './nav-links';
import { Wordmark } from './Wordmark';

/**
 * A three-column editorial header: navigation left, wordmark centred, actions
 * right. It stays on ivory rather than riding over photography, so product
 * colour is never dimmed by a scrim to make the navigation legible.
 */
export function Header() {
  const settings = useSettings();
  const pathname = usePathname();
  const { user } = useAuth();
  const cart = useStore((state) => state.cart);
  const { openCart, openSearch, openMenu } = useUIStore();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  // Cart count comes from persisted storage, so hold it back until hydration.
  const cartCount = mounted ? cart.reduce((total, item) => total + item.quantity, 0) : 0;

  return (
    <header className="fixed inset-x-0 top-0 z-header border-b border-border bg-background/90 backdrop-blur-[6px] supports-[backdrop-filter]:bg-background/75">
      {/* Announcement strip — one promise, no carousel. */}
      {settings.announcement ? (
        <div className="flex h-9 items-center justify-center bg-surface-inverse px-gutter text-background">
          <p className="truncate text-center text-caption tracking-[0.08em]">
            {settings.announcement}
          </p>
        </div>
      ) : null}

      <div className="container-editorial">
        <div className="grid h-16 grid-cols-[1fr_auto_1fr] items-center gap-4 lg:h-22">
          {/* Left: navigation (desktop) / menu (mobile) */}
          <div className="flex items-center gap-1 justify-self-start">
            <button
              type="button"
              onClick={openMenu}
              aria-label="Open menu"
              className="-ml-2 inline-flex h-10 w-10 items-center justify-center transition-opacity duration-fast hover:opacity-60 lg:hidden"
            >
              <Menu aria-hidden="true" className="h-5 w-5" />
            </button>

            <nav aria-label="Primary" className="hidden lg:block">
              <ul className="flex items-center gap-8">
                {primaryNav.map((link) => {
                  const active = pathname === link.href || pathname.startsWith(`${link.href}/`);
                  return (
                    <li key={link.href}>
                      <Link
                        href={link.href}
                        aria-current={active ? 'page' : undefined}
                        className={cn(
                          'link-underline text-nav font-medium uppercase transition-opacity duration-fast',
                          active ? 'opacity-100' : 'opacity-60 hover:opacity-100'
                        )}
                      >
                        {link.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>
          </div>

          {/* Centre: wordmark */}
          <div className="justify-self-center">
            <Wordmark size="md" />
          </div>

          {/* Right: actions */}
          <div className="flex items-center gap-0.5 justify-self-end sm:gap-1">
            <button
              type="button"
              onClick={openSearch}
              aria-label="Search"
              className="inline-flex h-10 w-10 items-center justify-center transition-opacity duration-fast hover:opacity-60"
            >
              <Search aria-hidden="true" className="h-[1.1rem] w-[1.1rem]" />
            </button>

            <Link
              href={user ? '/account' : '/auth'}
              aria-label={user ? 'Your account' : 'Sign in'}
              className="hidden h-10 w-10 items-center justify-center transition-opacity duration-fast hover:opacity-60 sm:inline-flex"
            >
              <User aria-hidden="true" className="h-[1.1rem] w-[1.1rem]" />
            </Link>

            <button
              type="button"
              onClick={openCart}
              aria-label={
                cartCount > 0 ? `Cart, ${cartCount} item${cartCount === 1 ? '' : 's'}` : 'Cart'
              }
              className="-mr-2 inline-flex h-10 items-center justify-center gap-1.5 px-2 transition-opacity duration-fast hover:opacity-60"
            >
              <ShoppingBag aria-hidden="true" className="h-[1.1rem] w-[1.1rem]" />
              <span
                aria-hidden="true"
                className={cn(
                  'min-w-[1ch] text-caption tabular-nums transition-opacity duration-fast',
                  cartCount > 0 ? 'opacity-100' : 'opacity-40'
                )}
              >
                {cartCount}
              </span>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
