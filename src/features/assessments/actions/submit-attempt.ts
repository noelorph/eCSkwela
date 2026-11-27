"use server";

import { revalidatePath } from "next/cache";
import { PAGE_PATTERNS } from "@/src/config/page-patterns";
import { PATHS } from "@/src/config/paths";
import type { CourseActionState } from "@/src/features/courses/shared/types/action-state";
import { runCourseMutation } from "@/src/features/courses/shared/mutations/course-mutation.server";
import { attemptForm } from "../schemas/attempt-form.schema";
import { STALE_ANSWERS_MESSAGE } from "./attempt-messages";

export async function submitAssessment(_previous: CourseActionState, form: FormData): Promise<CourseActionState> {
  const result = await runCourseMutation("student", attemptForm, form,
    "Answer every question before submitting the assessment.", STALE_ANSWERS_MESSAGE,
    (client, input) => client.rpc("finalize_assessment_attempt", {
      p_attempt_id: input.attempt_id,
      p_expected_answer_revision: input.answer_revision,
    }));
  if (result.status === "error") return result;
  revalidatePath(PATHS.STUDENT.HOME);
  revalidatePath(PATHS.STUDENT.DIAGNOSTIC);
  revalidatePath(PATHS.STUDENT.ATTEMPT(result.input.attempt_id));
  revalidatePath(PAGE_PATTERNS.STUDENT.COURSE, "page");
  revalidatePath(PAGE_PATTERNS.STUDENT.COURSE_LEARN, "page");
  revalidatePath(PAGE_PATTERNS.STUDENT.COURSE_PROGRESS, "page");
  return { status: "success", message: "Assessment submitted." };
}
