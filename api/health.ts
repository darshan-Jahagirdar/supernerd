import { createServiceClient } from '../server/db/service.js';
import { healthSchema } from '../shared/health.js';

export async function GET() {
  let db = false;
  try {
    // PostgREST checks schema privileges even before the first table exists.
    const { data } = await createServiceClient().getOpenApiSpec();
    db = Boolean(data?.paths);
  } catch {
    // Never expose configuration or upstream errors in the public response.
  }

  return Response.json(healthSchema.parse({ ok: db, db }), {
    status: db ? 200 : 503,
    headers: { 'Cache-Control': 'no-store' },
  });
}
