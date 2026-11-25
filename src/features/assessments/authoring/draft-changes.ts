import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database, Json } from "@/src/infrastructure/supabase/database.types";
import { distinctIds, explicitBoolean, jsonFormField, versionFields } from "@/src/features/courses/course-form-fields";
import { feedbackPolicy, normalizePassingPercentage } from "../course-policy";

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

// Node's raw JSON wrapper serializes the validated decimal as an unquoted number.
const exactJson = JSON as JSON & { rawJSON(value: string): { readonly rawJSON: string } };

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

async function checkCourseAssessment(
  client: SupabaseClient<Database>, input: z.infer<typeof assessmentVersionForm>,
): Promise<{ code: string } | null> {
  const { data, error } = await client.from("assessment_versions").select("id")
    .eq("id", input.version_id).eq("course_version_id", input.course_version_id).eq("purpose", "course").maybeSingle();
  if (error) return error;
  return data ? null : { code: "42501" };
}

export async function reviewCourseAssessment(
  client: SupabaseClient<Database>, input: z.infer<typeof assessmentVersionForm>,
) {
  const error = await checkCourseAssessment(client, input);
  if (error) return { data: null, error };

  return client.rpc("review_assessment_draft", {
    p_version_id: input.version_id,
    p_expected_revision: input.draft_revision,
  });
}

export async function deleteCourseAssessment(
  client: SupabaseClient<Database>, input: z.infer<typeof assessmentVersionForm>,
) {
  const error = await checkCourseAssessment(client, input);
  if (error) return { data: null, error };

  return client.rpc("delete_assessment_draft", {
    p_version_id: input.version_id,
    p_expected_revision: input.draft_revision,
  });
}

export async function saveAssessmentDraftChanges(
  client: SupabaseClient<Database>, input: z.infer<typeof assessmentDraftForm>,
) {
  const error = await checkCourseAssessment(client, input);
  if (error) return { data: null, error };

  if (input.source === "generated") {
    const course = await client.from("course_versions").select("format").eq("id", input.course_version_id).single();
    if (course.error) return { data: null, error: course.error };
    const message = course.data.format === "video"
      ? "Video assessments must be authored manually."
      : "Generated assessments are not available.";
    return { data: null, error: { code: "22023", message } };
  }

  const policy: Json = {
    version: 1,
    passing_percentage: input.passing_percentage === "" ? undefined : exactJson.rawJSON(input.passing_percentage),
    attempt_limit: input.attempt_limit === "" ? undefined : input.attempt_limit,
    feedback: input.feedback || undefined,
  };

  return client.rpc("save_assessment_draft", {
    p_version_id: input.version_id,
    p_expected_revision: input.draft_revision,
    p_changes: {
      title: input.title,
      required_for_completion: input.assessment_required === "" ? null : input.assessment_required,
      policy,
      questions: input.questions?.map((question, index) => ({
        ...question,
        position: index + 1,
        options: question.options.map((option, optionIndex) => ({ ...option, position: optionIndex + 1 })),
        explanation: question.explanation?.trim() ? question.explanation : null,
      })),
    },
  });
}
