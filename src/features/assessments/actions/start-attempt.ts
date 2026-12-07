"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { PAGE_PATTERNS } from "@/src/config/page-patterns";
import { PATHS } from "@/src/config/paths";
import type { CourseActionState } from "@/src/features/courses/shared/types/action-state";
import { readSavedId, runCourseMutation, unconfirmedCourseAction } from "@/src/features/courses/shared/mutations/course-mutation.server";
import { courseChangedMessage } from "@/src/features/learning/shared/course-change-message";
import { startAttemptForm } from "../schemas/start-attempt.schema";

export async function startAssessment(_previous: CourseActionState, form: FormData): Promise<CourseActionState> {
  const result = await runCourseMutation(
    "student",
    startAttemptForm,
    form,
    "The assessment could not be started. Check the remaining attempts on your course.",
    courseChangedMessage,
    (client, input) => client.rpc("start_assessment_attempt", {
      p_enrollment_id: input.enrollment_id,
      p_version_id: input.version_id,
    }),
  );
  if (result.status === "error") return result;

  const id = readSavedId(result.data);
  if (!id) return unconfirmedCourseAction("Assessment start could not be confirmed. Reload your course to resume.");

  revalidatePath(PAGE_PATTERNS.STUDENT.COURSE_LEARN, "page");
  redirect(PATHS.STUDENT.ATTEMPT(id));
}
