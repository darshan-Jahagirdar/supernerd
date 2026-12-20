import { z } from 'zod';

export const healthSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), db: z.literal(true) }),
  z.object({ ok: z.literal(false), db: z.literal(false) }),
]);
export type Health = z.infer<typeof healthSchema>;
