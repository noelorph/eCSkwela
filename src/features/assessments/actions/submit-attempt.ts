"use server";

import { revalidatePath } from "next/cache";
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
  revalidatePath("/student");
  revalidatePath("/student/diagnostic");
  revalidatePath("/(account)/student/attempts/[attemptId]", "page");
  revalidatePath("/(account)/student/courses/[courseId]", "page");
  revalidatePath("/(account)/student/courses/[courseId]/learn", "page");
  revalidatePath("/(account)/student/courses/[courseId]/progress", "page");
  return { status: "success", message: "Assessment submitted." };
}
