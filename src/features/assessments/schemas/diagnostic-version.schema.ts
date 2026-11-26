import { z } from "zod";

export const diagnosticVersion = z.object({
  id: z.uuid(),
  question_count: z.number().int().positive(),
  topics: z.array(z.object({ topic_id: z.uuid(), name: z.string() })),
});

export type DiagnosticVersion = z.infer<typeof diagnosticVersion>;
