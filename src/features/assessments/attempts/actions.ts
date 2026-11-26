"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { CourseActionState } from "@/src/features/courses/action-state";
import { actionFailure, readSavedId, runCourseMutation } from "@/src/features/courses/course-mutation";
import { refreshCourse, enrollmentForm } from "@/src/features/learning/enrollment/enrollment-form";
import { STALE_ANSWERS_MESSAGE } from "../actions/attempt-messages";
import { attemptForm } from "../schemas/attempt-form.schema";

const optionalFormId = z.union([z.uuid(), z.literal("").transform(() => undefined)]).optional();

const navigationForm = attemptForm.extend({
  destination: z.union([z.literal("review"), z.uuid()]),
  question_id: optionalFormId,
  selected_option_id: optionalFormId,
}).refine(({ question_id, selected_option_id }) => !selected_option_id || Boolean(question_id));

export async function startAssessment(_previous: CourseActionState, form: FormData): Promise<CourseActionState> {
  const result = await runCourseMutation("student", enrollmentForm.extend({ version_id: z.uuid() }), form,
    "The assessment could not be started. Check the remaining attempts on your course.", refreshCourse,
    (client, input) => client.rpc("start_assessment_attempt", { p_enrollment_id: input.enrollment_id, p_version_id: input.version_id }));
  if (result.status === "error") return result;
  const id = readSavedId(result.data);
  if (!id) return actionFailure("UNAVAILABLE", "Assessment start could not be confirmed. Reload your course to resume.");
  revalidatePath("/(account)/student/courses/[courseId]/learn", "page");
  redirect(`/student/attempts/${id}`);
}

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
  revalidatePath("/(account)/student/attempts/[attemptId]", "page");
  return { status: "success", message: "Progress saved." };
}
