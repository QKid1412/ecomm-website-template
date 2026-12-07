'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';

/**
 * Reads `?token=` once, then removes it from the address bar so it does not linger in
 * history, screenshots or copied links.
 */
export function useUrlToken(): string {
  const searchParams = useSearchParams();
  const [token] = useState(() => searchParams.get('token') ?? '');
  useEffect(() => {
    if (token) window.history.replaceState(null, '', window.location.pathname);
  }, [token]);
  return token;
}
