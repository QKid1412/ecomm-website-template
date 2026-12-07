import { getCachedCatalogue } from '@/app/db/queries/catalogue';
import { route } from '@/app/lib/api';

/** Public catalogue for client components (search, mobile menu, comparison game). */
export const dynamic = 'force-dynamic';

export const GET = route(async () => Response.json(await getCachedCatalogue()));
