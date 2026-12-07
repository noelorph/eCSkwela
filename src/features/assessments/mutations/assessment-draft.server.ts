import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod";
import type { DatabaseResponse } from "@/src/features/courses/shared/queries/course-reads.server";
import type { Database, Json } from "@/src/infrastructure/supabase/database.types";
import type { assessmentDraftForm, assessmentVersionForm } from "../schemas/assessment-draft.schema";

type AssessmentDraft = Database["public"]["Tables"]["assessment_versions"]["Row"];

// Node's raw JSON wrapper serializes the validated decimal as an unquoted number.
const exactJson = JSON as JSON & { rawJSON(value: string): { readonly rawJSON: string } };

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
): Promise<DatabaseResponse<AssessmentDraft>> {
  const error = await checkCourseAssessment(client, input);
  if (error) return { data: null, error };

  return client.rpc("review_assessment_draft", {
    p_version_id: input.version_id,
    p_expected_revision: input.draft_revision,
  });
}

export async function deleteCourseAssessment(
  client: SupabaseClient<Database>, input: z.infer<typeof assessmentVersionForm>,
): Promise<DatabaseResponse<string>> {
  const error = await checkCourseAssessment(client, input);
  if (error) return { data: null, error };

  return client.rpc("delete_assessment_draft", {
    p_version_id: input.version_id,
    p_expected_revision: input.draft_revision,
  });
}

export async function saveAssessmentDraftChanges(
  client: SupabaseClient<Database>, input: z.infer<typeof assessmentDraftForm>,
): Promise<DatabaseResponse<AssessmentDraft>> {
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

  return client.rpc("save_assessment_draft", {
    p_version_id: input.version_id,
    p_expected_revision: input.draft_revision,
    p_changes: assessmentDraftChanges(input),
  });
}

export function assessmentDraftChanges(
  input: Omit<z.infer<typeof assessmentDraftForm>, "version_id" | "draft_revision" | "course_version_id">,
) {
  const policy: Json = {
    version: 1,
    passing_percentage: input.passing_percentage === "" ? undefined : exactJson.rawJSON(input.passing_percentage),
    attempt_limit: input.attempt_limit === "" ? undefined : input.attempt_limit,
    feedback: input.feedback || undefined,
  };
  return {
    title: input.title,
    required_for_completion: input.assessment_required === "" ? null : input.assessment_required,
    policy,
    questions: input.questions?.map((question, index) => ({
      ...question,
      position: index + 1,
      options: question.options.map((option, optionIndex) => ({ ...option, position: optionIndex + 1 })),
      explanation: question.explanation?.trim() ? question.explanation : null,
    })),
  };
}
