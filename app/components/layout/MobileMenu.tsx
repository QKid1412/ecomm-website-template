'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

import { useAuth } from '@/app/context/AuthContext';
import { useUIStore } from '@/app/lib/ui-store';
import { Overlay, OverlayHeader } from '@/app/components/ui/overlay';
import { primaryNav, secondaryNav } from './nav-links';

interface Category {
  id: string;
  name: string;
  slug: string;
}

/**
 * Not a squeezed desktop navigation: large serif destinations first, the live
 * collection list second, account actions pinned to the bottom of the sheet.
 */
export function MobileMenu() {
  const { menuOpen, closeMenu } = useUIStore();
  const { user, signOut } = useAuth();
  const pathname = usePathname();
  const [categories, setCategories] = useState<Category[]>([]);

  // Collections come from the server catalogue route, which reads Neon.
  useEffect(() => {
    if (!menuOpen || categories.length > 0) return;

    const controller = new AbortController();

    (async () => {
      try {
        const response = await fetch('/api/catalogue', { signal: controller.signal });
        if (!response.ok) return;
        const data = (await response.json()) as { categories?: Category[] };
        if (data.categories) setCategories(data.categories);
      } catch {
        /* The menu is still usable without the collection list. */
      }
    })();

    return () => controller.abort();
  }, [menuOpen, categories.length]);

  // Any navigation closes the sheet.
  useEffect(() => {
    closeMenu();
  }, [pathname, closeMenu]);

  return (
    <Overlay open={menuOpen} onClose={closeMenu} side="left" label="Menu">
      <OverlayHeader title="Menu" onClose={closeMenu} closeLabel="Close menu" />

      <div className="flex-1 overflow-y-auto overscroll-contain px-gutter py-8">
        <nav aria-label="Primary">
          <ul className="space-y-1">
            {primaryNav.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  onClick={closeMenu}
                  className="block py-2 font-serif text-[1.75rem] leading-tight"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        {categories.length > 0 ? (
          <div className="mt-10">
            <p className="eyebrow mb-4">Collections</p>
            <ul className="space-y-3">
              {categories.map((category) => (
                <li key={category.id}>
                  <Link
                    href={`/collections/${category.slug}`}
                    onClick={closeMenu}
                    className="link-underline text-body text-muted-foreground hover:text-foreground"
                  >
                    {category.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="mt-10">
          <p className="eyebrow mb-4">More</p>
          <ul className="space-y-3">
            {secondaryNav.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  onClick={closeMenu}
                  className="link-underline text-body text-muted-foreground hover:text-foreground"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="border-t border-border px-gutter py-6">
        {user ? (
          <div className="space-y-3">
            <p className="text-caption text-muted-foreground">Signed in as {user.email}</p>
            <div className="flex items-center gap-4">
              <Link
                href="/account"
                onClick={closeMenu}
                className="link-underline text-nav font-medium uppercase"
              >
                Account
              </Link>
              <button
                type="button"
                onClick={() => {
                  closeMenu();
                  signOut();
                }}
                className="link-underline text-nav font-medium uppercase text-muted-foreground"
              >
                Sign out
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-4">
            <Link
              href="/auth"
              onClick={closeMenu}
              className="link-underline text-nav font-medium uppercase"
            >
              Sign in
            </Link>
            <Link
              href="/auth?mode=signup"
              onClick={closeMenu}
              className="link-underline text-nav font-medium uppercase text-muted-foreground"
            >
              Create account
            </Link>
          </div>
        )}
      </div>
    </Overlay>
  );
}
