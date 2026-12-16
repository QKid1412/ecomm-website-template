import { ensureProfile, PROFILE_FIELDS, updateProfile } from '@/app/db/queries/account';
import { HttpError, readBody, route } from '@/app/lib/api';
import { getUserRoles, requireUser } from '@/app/lib/auth/server';
import { rateLimit } from '@/app/lib/rate-limit';
import { unknownFields } from '@/app/lib/validation';

/** Longest accepted value per field: enough for real addresses, small enough to store safely. */
const MAX_LENGTH: Record<(typeof PROFILE_FIELDS)[number], number> = {
  full_name: 100,
  phone: 30,
  address: 200,
  city: 100,
  state: 100,
  postal_code: 20,
  country: 2,
};

export const GET = route(async () => {
  const user = await requireUser();
  const [profile, roles] = await Promise.all([
    ensureProfile(user.id, user.email),
    getUserRoles(user.id),
  ]);
  return Response.json({
    user: { id: user.id, email: user.email },
    profile,
    roles,
    isAdmin: roles.includes('admin'),
  });
});

export const PATCH = route(async (request: Request) => {
  const user = await requireUser();
  await rateLimit('accountWrite', user.id);
  const body = await readBody(request);
  const unknown = unknownFields(body, PROFILE_FIELDS);
  if (unknown) throw new HttpError(400, unknown);
  const fields: Record<string, string> = {};
  for (const field of PROFILE_FIELDS) {
    const value = body[field];
    if (value === undefined) continue;
    if (typeof value !== 'string') throw new HttpError(400, `${field} must be text`);
    const trimmed = value.trim();
    if (trimmed.length > MAX_LENGTH[field]) {
      throw new HttpError(400, `${field} can be at most ${MAX_LENGTH[field]} characters`, {
        fields: { [field]: `At most ${MAX_LENGTH[field]} characters` },
      });
    }
    // Shown in the studio, emails and packing slips: no control characters (tabs are fine).
    if (/[\u0000-\u0008\u000b-\u001f\u007f]/.test(trimmed)) {
      throw new HttpError(400, `${field} contains characters that are not allowed`, {
        fields: { [field]: 'Remove the special characters' },
      });
    }
    fields[field] = field === 'country' ? trimmed.toUpperCase() : trimmed;
  }
  if (fields.country && !/^[A-Z]{2}$/.test(fields.country)) {
    throw new HttpError(400, 'country must be a two-letter code', {
      fields: { country: 'Choose a country' },
    });
  }
  const update = fields;
  return Response.json({ profile: await updateProfile(user.id, update) });
});
