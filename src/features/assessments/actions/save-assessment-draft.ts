"use server";

import { revalidatePath } from "next/cache";
import { PAGE_PATTERNS } from "@/src/config/page-patterns";
import { PATHS } from "@/src/config/paths";
import type { CourseActionState } from "@/src/features/courses/shared/types/action-state";
import { loadLatestDraft } from "@/src/features/courses/authoring/actions/draft-messages";
import { runCourseMutation } from "@/src/features/courses/shared/mutations/course-mutation.server";
import { saveAssessmentDraftChanges } from "../mutations/assessment-draft.server";
import { assessmentDraftForm } from "../schemas/assessment-draft.schema";

export async function saveAssessmentDraft(
  _previous: CourseActionState, form: FormData,
): Promise<CourseActionState> {
  const result = await runCourseMutation("professor", assessmentDraftForm, form,
    "Check the assessment, answer options and policy fields.", loadLatestDraft, saveAssessmentDraftChanges);
  if (result.status === "error") return result;
  revalidatePath(PATHS.PROFESSOR.HOME);
  revalidatePath(PAGE_PATTERNS.PROFESSOR.COURSE, "page");
  return { status: "success", message: "Assessment saved." };
}
