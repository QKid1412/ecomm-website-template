import { StudioHeader } from '@/app/components/studio/StudioHeader';
import { TeamManager } from '@/app/components/studio/TeamManager';
import { listTeam } from '@/app/db/queries/studio-team';
import { requireAdminPage } from '@/app/lib/auth/server';
import { pluralize } from '@/app/lib/format';

export const metadata = { title: 'Team' };

export default async function TeamPage() {
  const me = await requireAdminPage('/admin/team');
  const members = await listTeam();
  return (
    <>
      <StudioHeader
        title="Team"
        description={`Who can open the studio. ${pluralize(members.length, 'administrator')}; every change they make is in the activity log.`}
        breadcrumbs={[{ label: 'Studio', href: '/admin' }, { label: 'Team' }]}
      />
      <TeamManager members={members} myId={me.id} />
    </>
  );
}
