import "server-only";
import { z } from "zod";

const recordedTime = z.iso.datetime({ offset: true });
const source = {
  ref: z.string(),
  source_id: z.uuid(),
  recorded_at: recordedTime,
};
const profileEntry = {
  ...source,
  text: z.string().refine((text) => text.trim().length > 0),
  topic_id: z.uuid().nullable(),
};
const counts = { correct_count: z.int().nonnegative(), question_count: z.int().positive() };
const topicResult = z.strictObject({ topic_id: z.uuid(), ...counts })
  .refine(({ correct_count, question_count }) => correct_count <= question_count);
const assessment = {
  ...source,
  ...counts,
  assessment_version_id: z.uuid(),
  topic_results: z.array(topicResult),
};
const course = { course_id: z.uuid(), course_version_id: z.uuid() };

const entrySchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("interest"), ...profileEntry }),
  z.strictObject({ kind: z.literal("claimed_skill"), ...profileEntry }),
  z.strictObject({ kind: z.literal("diagnostic"), ...assessment }),
  z.strictObject({
    kind: z.literal("course_assessment"), ...assessment, ...course,
    assessment_id: z.uuid(), passed: z.boolean(),
  }),
  z.strictObject({ kind: z.literal("completion"), ...source, ...course }),
]);

const kindOrder = ["interest", "claimed_skill", "diagnostic", "course_assessment", "completion"] as const;

export const evidenceSnapshotSchema = z.strictObject({
  version: z.literal(1),
  prepared_at: recordedTime,
  entries: z.array(entrySchema),
}).refine(({ entries }) => {
  let previousKind = 0;
  let diagnostics = 0;
  const assessments = new Set<string>();
  for (const [index, entry] of entries.entries()) {
    const kind = kindOrder.indexOf(entry.kind);
    if (kind < previousKind || entry.ref !== `e${index + 1}`) return false;
    previousKind = kind;
    if (entry.kind === "diagnostic") diagnostics += 1;
    if ("correct_count" in entry && entry.correct_count > entry.question_count) return false;
    if (entry.kind === "course_assessment") {
      if (assessments.has(entry.assessment_id)) return false;
      assessments.add(entry.assessment_id);
    }
  }
  return diagnostics === 1;
});

export type EvidenceSnapshot = z.infer<typeof evidenceSnapshotSchema>;
