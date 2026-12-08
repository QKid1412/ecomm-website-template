'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';

import { Button } from '@/app/components/ui/button';

/** Marks a contact message handled, or open again; the list then refreshes from the server. */
export function MessageToggle({ messageId, handled }: { messageId: string; handled: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const toggle = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/admin/messages/${messageId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ handled: !handled }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        toast.error(data.error ?? 'Could not update the message');
        return;
      }
      toast.success(handled ? 'Moved back to open' : 'Marked handled');
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button type="button" size="sm" variant="outline" disabled={busy} onClick={toggle}>
      {busy ? 'Saving…' : handled ? 'Reopen' : 'Mark handled'}
    </Button>
  );
}
