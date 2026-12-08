'use client';

import { usePathname } from 'next/navigation';

import { CartDrawer } from './cart/CartDrawer';
import { Header } from './layout/Header';
import { MobileMenu } from './layout/MobileMenu';
import { SearchOverlay } from './layout/SearchOverlay';
import { SiteFooter } from './layout/SiteFooter';

/**
 * Focused flows that bring their own minimal header (wordmark and a way back) and should not offer
 * the store's navigation or a whole footer of exits.
 */
const BARE_ROUTES = ['/checkout', '/payment-success'];
/** The studio brings its own navigation. */
const STUDIO_ROUTE = '/admin';

export default function ClientLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  const bare = BARE_ROUTES.some((route) => pathname.startsWith(route));
  if (pathname === STUDIO_ROUTE || pathname.startsWith(`${STUDIO_ROUTE}/`)) return <>{children}</>;

  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-toast focus:bg-foreground focus:px-4 focus:py-3 focus:text-nav focus:uppercase focus:text-background"
      >
        Skip to content
      </a>

      {bare ? null : <Header />}

      <main id="main" className={bare ? 'flex-1' : 'flex-1 pt-[var(--header-h)]'}>
        {children}
      </main>

      {bare ? null : <SiteFooter />}

      <CartDrawer />
      <MobileMenu />
      <SearchOverlay />
    </div>
  );
}
