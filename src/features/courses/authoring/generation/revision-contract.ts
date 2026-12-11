import { z } from "zod";
import { draftLesson } from "../schemas/draft-lesson.schema.ts";

export const revisionTarget = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("lesson"), lessonId: z.uuid() }),
  z.strictObject({ kind: z.literal("question"), assessmentId: z.uuid(), questionId: z.uuid() }),
]);
export type RevisionTarget = z.infer<typeof revisionTarget>;

const boundedText = z.string().max(100_000).refine((text) => !text.includes("\0"));
export const revisionLessonFields = draftLesson.pick({ title: true, body_markdown: true }).strict().extend({
  title: boundedText.nullable(),
  body_markdown: boundedText.nullable(),
});
export const revisionQuestionFields = z.strictObject({
  prompt: boundedText.nullable(),
  options: z.array(z.strictObject({ id: z.uuid(), text: boundedText })).max(250),
  correct_option_id: z.uuid().nullable(),
  explanation: boundedText.nullable(),
}).refine(({ options, correct_option_id }) =>
  new Set(options.map(({ id }) => id)).size === options.length &&
  (correct_option_id === null || options.some(({ id }) => id === correct_option_id)));

export const revisionFields = z.union([revisionLessonFields, revisionQuestionFields]);
export type RevisionFields = z.infer<typeof revisionFields>;
export type RevisionLessonFields = z.infer<typeof revisionLessonFields>;
export type RevisionQuestionFields = z.infer<typeof revisionQuestionFields>;

export const revisionField = z.enum(["title", "body_markdown", "prompt", "options", "correct_option_id", "explanation"]);
export type RevisionField = z.infer<typeof revisionField>;

export const revisionProposal = z.object({
  id: z.uuid(),
  target: revisionTarget,
  status: z.enum(["pending", "superseded", "dismissed", "stale", "saved"]),
  before: revisionFields,
  after: revisionFields,
  changedFields: z.array(revisionField).min(1),
  dependsOn: z.array(revisionField).min(1),
  draftRevision: z.int().positive(),
  assessmentRevision: z.int().positive().nullable(),
  references: z.array(z.string()),
});
export type RevisionProposal = z.infer<typeof revisionProposal>;

export const revisionReply = z.object({
  kind: z.enum(["explanation", "clarification", "conflict", "proposal"]),
  target: revisionTarget.nullable(),
  proposal: revisionProposal.nullable(),
});

export type RevisionSourcePassage = {
  reference: string;
  position: number | null;
  page_number: number | null;
  slide_number: number | null;
  text: string | null;
  method: "native" | "ocr" | "professor" | "unavailable";
  corrected: boolean;
  figure_label?: string;
};
export type RevisionSource = {
  filename: string | null;
  originalFileId: string | null;
  reviewRevision: number | null;
  passages: RevisionSourcePassage[];
};

export const revisionBasis = z.object({
  draftRevision: z.int().positive(),
  assessmentRevision: z.int().positive().nullable(),
});
export const revisionWorkingTarget = revisionBasis.extend({ target: revisionTarget, fields: revisionFields });
export type RevisionWorkingTarget = z.infer<typeof revisionWorkingTarget>;
export const revisionResolutionInput = z.object({
  draftId: z.uuid(),
  message: z.string().trim().min(1).max(2_000).refine((text) => !text.includes("\0")),
  target: revisionTarget.nullish(),
  labels: z.array(z.object({ target: revisionTarget, label: z.string().max(2_000) })).optional(),
});
export const revisionSendInput = revisionResolutionInput.extend({
  requestKey: z.uuid(),
  revision: z.int().nonnegative(),
  working: revisionWorkingTarget.nullish(),
});
export const revisionDecisionInput = z.object({
  draftId: z.uuid(),
  requestKey: z.uuid(),
  proposalId: z.uuid(),
  decision: z.enum(["apply", "dismiss"]),
  working: revisionWorkingTarget.optional(),
});
