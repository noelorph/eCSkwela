import { z } from "zod";

export const attemptForm = z.object({
  attempt_id: z.uuid(),
  answer_revision: z.string().regex(/^(?:0|[1-9][0-9]*)$/).transform(Number).pipe(z.number().int().max(2_147_483_647)),
});
