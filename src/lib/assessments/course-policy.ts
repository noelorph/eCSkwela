import { z } from "zod";

export const feedbackPolicy = z.enum(["immediate", "after_attempt_limit", "never"]);

const diagnosticPolicy = z.object({
  version: z.literal(1),
  feedback: z.enum(["immediate", "never"]),
});

export function readDiagnosticPolicy(value: unknown): z.infer<typeof diagnosticPolicy> | null {
  const result = diagnosticPolicy.safeParse(value);
  return result.success ? result.data : null;
}

export const courseAssessmentPolicy = z.object({
  version: z.literal(1),
  passing_percentage: z.number().min(0).max(100),
  attempt_limit: z.union([z.literal("unlimited"), z.number().int().min(1).max(2_147_483_647)]),
  feedback: feedbackPolicy,
});

export function readAssessmentPolicy(value: unknown): z.infer<typeof courseAssessmentPolicy> | null {
  const result = courseAssessmentPolicy.safeParse(value);
  return result.success ? result.data : null;
}

const draftPolicy = courseAssessmentPolicy.partial();

export function readDraftAssessmentPolicy(value: unknown): z.infer<typeof draftPolicy> | null {
  const result = draftPolicy.safeParse(value);
  return result.success ? result.data : null;
}
