import { z } from "zod";
import { distinctIds, explicitBoolean, jsonFormField, versionFields } from "@/src/features/courses/shared/schemas/course-form-fields";
import { feedbackPolicy, normalizePassingPercentage } from "./assessment-policy.schema";

const passingPercentage = z.string().trim().transform((value, context) => {
  if (value === "") return "";
  const exactPercentage = normalizePassingPercentage(value);
  if (exactPercentage !== null) return exactPercentage;
  context.addIssue({
    code: "custom",
    message: "Enter a passing percentage from 0 to 100 with at most 16,383 fractional digits.",
  });
  return z.NEVER;
});

const attemptLimit = z.string().trim().regex(/^[1-9][0-9]*$/).transform(Number)
  .pipe(z.number().int().max(2_147_483_647));

export const assessmentVersionForm = z.object({ ...versionFields, course_version_id: z.uuid() });

const draftQuestion = z.object({
  id: z.uuid(),
  type: z.enum(["multiple_choice", "true_false"]).nullable(),
  prompt: z.string().nullable(),
  options: z.array(z.object({ id: z.uuid(), text: z.string() })),
  correct_option_id: z.uuid().nullable(),
  explanation: z.string().nullable(),
  topic_ids: distinctIds,
  lesson_ids: distinctIds,
}).refine(
  (question) => question.correct_option_id === null ||
    question.options.some((option) => option.id === question.correct_option_id),
  { path: ["correct_option_id"], message: "Choose a correct answer from this question's options." },
);

export type DraftQuestionInput = z.infer<typeof draftQuestion>;

const draftQuestions = z.array(draftQuestion)
  .refine((questions) => new Set(questions.map((question) => question.id)).size === questions.length,
    "Each question must have a distinct identifier.")
  .refine((questions) => {
    const optionIds = questions.flatMap((question) => question.options.map((option) => option.id));
    return new Set(optionIds).size === optionIds.length;
  }, "Each answer option must have a distinct identifier.");

export const assessmentDraftForm = assessmentVersionForm.extend({
  title: z.string().trim(),
  questions: jsonFormField(draftQuestions).optional(),
  source: z.enum(["manual", "generated"]).optional(),
  passing_percentage: passingPercentage,
  attempt_limit: z.union([z.enum(["", "unlimited"]), attemptLimit]),
  feedback: z.union([z.literal(""), feedbackPolicy]),
  assessment_required: z.union([z.literal(""), explicitBoolean]),
});
