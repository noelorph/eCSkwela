"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { CourseActionState } from "@/src/features/courses/shared/types/action-state";
import { actionFailure, readSavedId, runCourseMutation } from "@/src/features/courses/shared/mutations/course-mutation.server";
import { refreshCourse } from "@/src/features/learning/enrollment/enrollment-form";
import { startAttemptForm } from "../schemas/start-attempt.schema";

export async function startAssessment(_previous: CourseActionState, form: FormData): Promise<CourseActionState> {
  const result = await runCourseMutation(
    "student",
    startAttemptForm,
    form,
    "The assessment could not be started. Check the remaining attempts on your course.",
    refreshCourse,
    (client, input) => client.rpc("start_assessment_attempt", {
      p_enrollment_id: input.enrollment_id,
      p_version_id: input.version_id,
    }),
  );
  if (result.status === "error") return result;

  const id = readSavedId(result.data);
  if (!id) return actionFailure("UNAVAILABLE", "Assessment start could not be confirmed. Reload your course to resume.");

  revalidatePath("/(account)/student/courses/[courseId]/learn", "page");
  redirect(`/student/attempts/${id}`);
}
