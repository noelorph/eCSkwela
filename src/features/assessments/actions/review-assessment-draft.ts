"use server";

import { revalidatePath } from "next/cache";
import { PAGE_PATTERNS } from "@/src/config/page-patterns";
import type { CourseActionState } from "@/src/features/courses/shared/types/action-state";
import { loadLatestDraft } from "@/src/features/courses/authoring/actions/draft-messages";
import { runCourseMutation } from "@/src/features/courses/shared/mutations/course-mutation.server";
import { reviewCourseAssessment } from "../mutations/assessment-draft.server";
import { assessmentVersionForm } from "../schemas/assessment-draft.schema";

export async function reviewAssessmentDraft(
  _previous: CourseActionState, form: FormData,
): Promise<CourseActionState> {
  const result = await runCourseMutation("professor", assessmentVersionForm, form,
    "Complete the question, correct answer and assessment policies before confirming review.", loadLatestDraft,
    reviewCourseAssessment);
  if (result.status === "error") return result;
  revalidatePath(PAGE_PATTERNS.PROFESSOR.COURSE, "page");
  return { status: "success", message: "Assessment review confirmed." };
}
