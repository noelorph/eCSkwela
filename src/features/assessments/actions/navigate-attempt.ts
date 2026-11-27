"use server";

import { revalidatePath } from "next/cache";
import { PAGE_PATTERNS } from "@/src/config/page-patterns";
import type { CourseActionState } from "@/src/features/courses/shared/types/action-state";
import { runCourseMutation } from "@/src/features/courses/shared/mutations/course-mutation.server";
import { navigationForm } from "../schemas/navigate-attempt.schema";
import { STALE_ANSWERS_MESSAGE } from "./attempt-messages";

export async function navigateAssessment(_previous: CourseActionState, form: FormData): Promise<CourseActionState> {
  const result = await runCourseMutation("student", navigationForm, form,
    "Progress could not be saved. If the attempt was submitted, reload its result.", STALE_ANSWERS_MESSAGE,
    (client, input) => client.rpc("navigate_assessment_attempt", {
      p_attempt_id: input.attempt_id,
      p_expected_answer_revision: input.answer_revision,
      p_destination_question_id: input.destination === "review" ? undefined : input.destination,
      p_question_id: input.question_id,
      p_selected_option_id: input.selected_option_id,
    }));
  if (result.status === "error") return result;
  revalidatePath(PAGE_PATTERNS.STUDENT.ATTEMPT, "page");
  return { status: "success", message: "Progress saved." };
}
