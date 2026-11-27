"use server";

import { revalidatePath } from "next/cache";
import { PAGE_PATTERNS } from "@/src/config/page-patterns";
import { PATHS } from "@/src/config/paths";
import type { CourseActionState } from "@/src/features/courses/shared/types/action-state";
import { actionFailure, readSavedId, runCourseMutation } from "@/src/features/courses/shared/mutations/course-mutation.server";
import { courseChangedMessage } from "../../shared/course-change-message";
import { enrollmentReferenceSchema } from "../../shared/schemas/enrollment-reference.schema";

export async function recheckCourseCompletion(_previous: CourseActionState, form: FormData): Promise<CourseActionState> {
  const result = await runCourseMutation("student", enrollmentReferenceSchema, form,
    "Select an enrollment to check completion.", courseChangedMessage,
    (client, input) => client.rpc("verify_course_completion", { p_enrollment_id: input.enrollment_id }));
  if (result.status === "error") return result;
  revalidatePath(PATHS.STUDENT.HOME);
  revalidatePath(PAGE_PATTERNS.STUDENT.COURSE, "page");
  revalidatePath(PAGE_PATTERNS.STUDENT.COURSE_LEARN, "page");
  revalidatePath(PAGE_PATTERNS.STUDENT.COURSE_PROGRESS, "page");
  if (!readSavedId(result.data)) {
    return actionFailure("UNAVAILABLE", "Completion could not be verified. Check your course requirements.");
  }
  return { status: "success", message: "Course completion verified." };
}
