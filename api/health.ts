import { healthSchema } from '../shared/health.js';

export function GET() {
  return Response.json(healthSchema.parse({ ok: true }));
}
