import { sql } from 'drizzle-orm';

import { db } from '@/app/db';

/** Public liveness check; reports status only. Neon also backs rate limiting. */
export async function GET() {
  const timestamp = new Date().toISOString();
  try {
    await db.execute(sql`select 1`);
    return Response.json({ status: 'healthy', database: 'connected', timestamp });
  } catch (error) {
    console.error('Health check failed:', error);
    return Response.json({ status: 'unhealthy', database: 'down', timestamp }, { status: 503 });
  }
}
