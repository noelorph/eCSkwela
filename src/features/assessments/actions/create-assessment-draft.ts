"use server";

import { revalidatePath } from "next/cache";
import { PAGE_PATTERNS } from "@/src/config/page-patterns";
import { PATHS } from "@/src/config/paths";
import type { CourseActionState } from "@/src/features/courses/shared/types/action-state";
import { actionFailure, readSavedId, runCourseMutation } from "@/src/features/courses/shared/mutations/course-mutation.server";
import { createAssessmentForm } from "../schemas/create-assessment-draft.schema";

type AssessmentCreationResult =
  | Extract<CourseActionState, { status: "error" }>
  | { status: "success"; message: string; assessment_id: string };

export async function createAssessmentDraft(
  _previous: CourseActionState, form: FormData,
): Promise<AssessmentCreationResult> {
  const result = await runCourseMutation("professor", createAssessmentForm, form,
    "Select a current course draft before adding an assessment.",
    "The course or assessment draft has changed. Reload before adding another assessment.",
    (client, input) => client.rpc("create_assessment_draft", {
      p_course_version_id: input.version_id,
      p_expected_revision: input.draft_revision,
      p_request_key: input.request_key,
    }));
  if (result.status === "error") return result;
  const id = readSavedId(result.data);
  if (!id) return actionFailure("UNAVAILABLE", "Assessment creation could not be confirmed. Try again to recover the draft.");
  revalidatePath(PATHS.PROFESSOR.HOME);
  revalidatePath(PAGE_PATTERNS.PROFESSOR.COURSE, "page");
  return { status: "success", message: "Assessment draft added.", assessment_id: id };
}
