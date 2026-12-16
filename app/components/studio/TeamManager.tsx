'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';

import { Button } from '@/app/components/ui/button';
import type { TeamMember } from '@/app/db/queries/studio-team';
import { formatDate } from '@/app/lib/format';
import { call, fieldErrors, json } from './api';

const inputClass =
  'mt-1 block h-10 w-full rounded-md border border-input bg-background px-3 text-body-sm';

const HELP =
  'They need an account on this store with a confirmed email first. Administrators can change everything in the studio.';

function AddAdminForm() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const error = errors.email ?? errors._;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setErrors({});
    try {
      await call('/api/admin/team', json('POST', { email }));
      toast.success(`${email.trim()} is now an administrator`);
      setEmail('');
      router.refresh();
    } catch (error) {
      setErrors(fieldErrors(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
      <label className="text-body-sm">
        <span className="font-medium">Email address</span>
        <input
          type="email"
          className={inputClass}
          value={email}
          required
          autoComplete="off"
          aria-invalid={error ? true : undefined}
          aria-describedby="add-admin-help"
          onChange={(event) => setEmail(event.target.value)}
        />
      </label>
      <Button type="submit" disabled={busy}>
        Add administrator
      </Button>
      <p
        id="add-admin-help"
        role={error ? 'alert' : undefined}
        className={`text-caption sm:col-span-2 ${error ? 'text-destructive' : 'text-muted-foreground'}`}
      >
        {error ?? HELP}
      </p>
    </form>
  );
}

export function TeamManager({ members, myId }: { members: TeamMember[]; myId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);

  const remove = async (member: TeamMember) => {
    if (!window.confirm(`Remove ${member.email} as an administrator? Their account is kept.`)) {
      return;
    }
    setBusy(member.id);
    try {
      await call(`/api/admin/team/${member.id}`, { method: 'DELETE' });
      toast.success(`${member.email} is no longer an administrator`);
      router.refresh();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      <section
        aria-labelledby="add-admin-heading"
        className="rounded-md border border-border bg-background p-4"
      >
        <h2 id="add-admin-heading" className="eyebrow mb-4">
          Add an administrator
        </h2>
        <AddAdminForm />
      </section>

      <section
        aria-labelledby="team-heading"
        className="rounded-md border border-border bg-background"
      >
        <h2 id="team-heading" className="sr-only">
          Administrators
        </h2>
        <ul className="divide-y divide-border">
          {members.map((member) => {
            const isMe = member.id === myId;
            const reason = isMe
              ? 'You cannot remove yourself'
              : member.isOwner
                ? 'Set by OWNER_EMAIL in the hosting settings'
                : null;
            return (
              <li key={member.id} className="flex flex-wrap items-center justify-between gap-4 p-4">
                <div className="min-w-0">
                  <p className="text-body font-medium">
                    <Link
                      href={`/admin/customers/${member.id}`}
                      className="link-underline break-all"
                    >
                      {member.email}
                    </Link>
                  </p>
                  <p className="text-body-sm text-muted-foreground">
                    {member.name ? `${member.name} · ` : ''}
                    Administrator since {formatDate(member.adminSince)}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  {member.isOwner ? (
                    <span className="rounded-md border border-border px-2 py-0.5 text-caption">
                      Owner
                    </span>
                  ) : null}
                  {isMe ? (
                    <span className="rounded-md border border-border px-2 py-0.5 text-caption">
                      You
                    </span>
                  ) : null}
                  {reason ? (
                    <span className="sr-only">{reason}</span>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busy === member.id}
                      onClick={() => void remove(member)}
                      aria-label={`Remove ${member.email} as an administrator`}
                    >
                      Remove
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
