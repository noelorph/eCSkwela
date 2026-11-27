import { z } from "zod";

export const applicationDecisionSchema = z.strictObject({
  applicationId: z.uuid(),
  decision: z.enum(["approved", "rejected"]),
  reason: z.string().trim().min(1).max(500),
});
