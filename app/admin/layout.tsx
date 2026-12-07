import type { Metadata } from 'next';

import { StudioShell } from '@/app/components/studio/StudioShell';
import { requireAdminPage } from '@/app/lib/auth/server';

export const metadata: Metadata = {
  title: { default: 'Studio', template: '%s — Studio' },
  robots: { index: false, follow: false },
};

/** The studio. Each page checks again: layouts are not re-run on client navigation. */
export default async function StudioLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdminPage();
  return <StudioShell email={admin.email ?? ''}>{children}</StudioShell>;
}
