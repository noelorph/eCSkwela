"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { PAGE_PATTERNS } from "@/src/config/page-patterns";
import { PATHS } from "@/src/config/paths";
import { runCourseMutation, unconfirmedCourseAction } from "@/src/features/courses/shared/mutations/course-mutation.server";
import type { CourseActionState } from "@/src/features/courses/shared/types/action-state";
import { courseChangedMessage } from "../../shared/course-change-message";
import { enrolledCourseResponseSchema, enrollInCourseSchema } from "../schemas/enroll-in-course.schema";

export async function enrollInCourse(_previous: CourseActionState, form: FormData): Promise<CourseActionState> {
  const result = await runCourseMutation(
    "student",
    enrollInCourseSchema,
    form,
    "Select an available course version to enroll.",
    courseChangedMessage,
    (client, input) => client.rpc("enroll_in_course", {
      p_course_id: input.course_id,
      p_expected_version_id: input.version_id,
    }),
  );
  if (result.status === "error") return result;

  const enrollment = enrolledCourseResponseSchema.safeParse(result.data);
  if (!enrollment.success) {
    return unconfirmedCourseAction("Enrollment could not be confirmed. Reload to check your course.");
  }

  revalidatePath(PATHS.STUDENT.HOME);
  revalidatePath(PATHS.STUDENT.COURSES);
  revalidatePath(PAGE_PATTERNS.STUDENT.COURSE, "page");
  redirect(PATHS.STUDENT.COURSE_LEARN(enrollment.data.course_id));
}
