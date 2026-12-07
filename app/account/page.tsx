'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';

import { useAuth } from '@/app/context/AuthContext';
import { PageHeader } from '@/app/components/layout/PageHeader';
import { Notice, Skeleton } from '@/app/components/ui/states';
import { Button } from '@/app/components/ui/button';
import { postJson } from '@/app/lib/post';

const destinations = [
  {
    href: '/orders',
    title: 'Orders',
    body: 'Track what is on its way and revisit past purchases.',
  },
  {
    href: '/wishlist',
    title: 'Wishlist',
    body: 'Products you have saved for later, kept across devices.',
  },
  {
    href: '/settings',
    title: 'Details & preferences',
    body: 'Shipping address, contact details and appearance.',
  },
];

export default function AccountPage() {
  const { user, loading, signOut } = useAuth();
  const router = useRouter();
  const [isAdmin, setIsAdmin] = useState(false);
  const [emailVerified, setEmailVerified] = useState(true);
  const [notice, setNotice] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);

  useEffect(() => {
    if (!loading && !user) router.push('/auth?redirectTo=%2Faccount');
  }, [user, loading, router]);

  // Roles come from the server, which reads them from Neon for the session user.
  useEffect(() => {
    if (!user) {
      setIsAdmin(false);
      return;
    }

    const controller = new AbortController();

    (async () => {
      try {
        const response = await fetch('/api/me', { signal: controller.signal });
        if (!response.ok) return;
        const data = (await response.json()) as {
          isAdmin?: boolean;
          profile?: { email_verified?: boolean };
        };
        setIsAdmin(Boolean(data.isAdmin));
        setEmailVerified(data.profile?.email_verified !== false);
      } catch {
        setIsAdmin(false);
      }
    })();

    return () => controller.abort();
  }, [user]);

  const run = (action: () => Promise<void>) =>
    action().catch((error: Error) => setNotice({ tone: 'error', text: error.message }));

  const resendVerification = () =>
    run(async () => {
      await postJson('/api/auth/verify-email/resend');
      setNotice({
        tone: 'success',
        text: `A new confirmation link is on its way to ${user?.email}.`,
      });
    });

  const signOutEverywhere = () =>
    run(async () => {
      await postJson('/api/auth/sessions/revoke-all');
      await signOut();
    });

  if (loading) {
    return (
      <>
        <PageHeader eyebrow="Account" title="Your account" />
        <div className="container-editorial section space-y-4">
          <Skeleton className="h-4 w-48" />
          <Skeleton className="h-32 w-full" />
        </div>
      </>
    );
  }

  if (!user) return null;

  const displayName = user.name?.split(' ')[0] || null;

  return (
    <>
      <PageHeader
        eyebrow="Account"
        title={displayName ? `Hello, ${displayName}` : 'Your account'}
        description="Your orders, wishlist and details, in one place."
        meta={user.email ?? undefined}
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Account' }]}
      />

      <div className="container-editorial section">
        {notice ? (
          <Notice tone={notice.tone} className="mb-8">
            {notice.text}
          </Notice>
        ) : null}

        {emailVerified ? null : (
          <div className="mb-12 border border-border p-6 sm:p-8">
            <h2 className="font-serif text-h4">Confirm your email</h2>
            <p className="mt-2 max-w-measure text-body text-muted-foreground">
              We sent a link to {user.email}. Confirming it lets you recover your account and sign
              in with Google.
            </p>
            <Button variant="outline" className="mt-6" onClick={resendVerification}>
              Send a new link
            </Button>
          </div>
        )}

        <div className="grid gap-px border-t border-border bg-border sm:grid-cols-3">
          {destinations.map((destination) => (
            <Link
              key={destination.href}
              href={destination.href}
              className="group bg-background py-8 transition-colors duration-base hover:bg-surface sm:px-6 sm:py-10"
            >
              <h2 className="flex items-center justify-between gap-4 font-serif text-h4">
                {destination.title}
                <ArrowRight
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0 transition-transform duration-base ease-editorial group-hover:translate-x-1"
                />
              </h2>
              <p className="mt-3 max-w-[38ch] text-body text-muted-foreground">
                {destination.body}
              </p>
            </Link>
          ))}
        </div>

        {isAdmin ? (
          <div className="mt-12 border border-border p-6 sm:p-8">
            <p className="eyebrow">Studio</p>
            <h2 className="mt-3 font-serif text-h4">Administration</h2>
            <p className="mt-2 max-w-measure text-body text-muted-foreground">
              Manage products, orders and content.
            </p>
            <Button asChild variant="outline" className="mt-6">
              <Link href="/admin">Open the studio</Link>
            </Button>
          </div>
        ) : null}

        <div className="mt-12 flex flex-wrap gap-x-8 gap-y-4 border-t border-border pt-8">
          <button
            type="button"
            onClick={() => signOut()}
            className="link-underline text-nav font-medium uppercase text-muted-foreground hover:text-foreground"
          >
            Sign out
          </button>
          <button
            type="button"
            onClick={signOutEverywhere}
            className="link-underline text-nav font-medium uppercase text-muted-foreground hover:text-foreground"
          >
            Sign out of all devices
          </button>
        </div>
      </div>
    </>
  );
}
