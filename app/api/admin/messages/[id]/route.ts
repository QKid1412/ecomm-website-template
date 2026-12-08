import { setMessageHandled } from '@/app/db/queries/studio-messages';
import { HttpError, readBody, route } from '@/app/lib/api';
import { requireAdminWrite } from '@/app/lib/auth/server';
import { isUuid } from '@/app/lib/validation';

/** `{ handled: boolean }`: marks a contact message dealt with, or open again (not sign-ups). */
export const PATCH = route(
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const admin = await requireAdminWrite();
    const { id } = await params;
    if (!isUuid(id)) throw new HttpError(404, 'Message not found');

    const body = await readBody(request);
    const unknown = Object.keys(body).filter((key) => key !== 'handled');
    if (typeof body.handled !== 'boolean' || unknown.length) {
      throw new HttpError(400, 'Expected { handled: true | false }', {
        fields: { handled: 'Yes or no' },
      });
    }
    if (!(await setMessageHandled(admin, id, body.handled))) {
      throw new HttpError(404, 'Message not found');
    }
    return Response.json({ ok: true });
  }
);
