'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Bell } from 'lucide-react';
import { toast } from 'sonner';

import { useAuth } from '@/app/context/AuthContext';

/** For a sold-out product: one email when it is back, then the request is forgotten. */
export function StockAlertButton({
  productId,
  variantId,
}: {
  productId: string;
  variantId: string;
}) {
  const { user } = useAuth();
  const pathname = usePathname();
  const [subscribed, setSubscribed] = useState<boolean | null>(null);
  const url = `/api/products/${productId}/stock-alert?variant=${variantId}`;

  useEffect(() => {
    if (!user) return;
    fetch(url)
      .then((response) => (response.ok ? response.json() : { subscribed: false }))
      .then((data: { subscribed: boolean }) => setSubscribed(data.subscribed))
      .catch(() => setSubscribed(false));
  }, [user, url]);

  const className =
    'inline-flex items-center gap-2 text-nav font-medium uppercase link-underline disabled:opacity-40';

  if (!user) {
    return (
      <Link href={`/auth?redirectTo=${encodeURIComponent(pathname)}`} className={className}>
        <Bell aria-hidden="true" className="h-4 w-4" />
        Sign in to hear when it is back
      </Link>
    );
  }

  const toggle = async () => {
    const next = !subscribed;
    const response = await fetch(url, { method: next ? 'POST' : 'DELETE' }).catch(() => null);
    if (!response?.ok) return toast.error('Could not save that. Please try again.');
    setSubscribed(next);
    toast.success(next ? 'We will email you when it is back' : 'Alert removed');
  };

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={subscribed === null}
      aria-pressed={Boolean(subscribed)}
      className={className}
    >
      <Bell aria-hidden="true" className="h-4 w-4" />
      {subscribed ? 'We will email you · Undo' : 'Email me when it is back'}
    </button>
  );
}
