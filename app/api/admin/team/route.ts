import { addAdmin } from '@/app/db/queries/studio-team';
import { HttpError, readBody, route } from '@/app/lib/api';
import { requireAdminWrite } from '@/app/lib/auth/server';
import { parseTeamInput } from '@/app/lib/studio/team-input';

/** Makes an existing account with a confirmed email an administrator. */
export const POST = route(async (request: Request) => {
  const admin = await requireAdminWrite();
  const parsed = parseTeamInput(await readBody(request));
  if (!parsed.ok) throw new HttpError(400, 'Some fields need attention', { fields: parsed.errors });
  await addAdmin(admin, parsed.value.email);
  return Response.json({ ok: true }, { status: 201 });
});
