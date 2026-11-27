"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { CourseActionState } from "@/src/features/courses/shared/types/action-state";
import { actionFailure, runCourseMutation } from "@/src/features/courses/shared/mutations/course-mutation.server";
import { explicitBoolean } from "@/src/features/courses/shared/schemas/course-form-fields";
import { refreshCourse, courseForm } from "./enrollment-form";

export async function setCourseBookmark(_previous: CourseActionState, form: FormData): Promise<CourseActionState> {
  const result = await runCourseMutation("student", courseForm.extend({ saved: explicitBoolean }), form,
    "Check the course bookmark and try again.", refreshCourse,
    (client, input) => client.rpc("set_course_bookmark", { p_course_id: input.course_id, p_saved: input.saved }));
  if (result.status === "error") return result;
  revalidatePath("/student");
  revalidatePath("/student/courses");
  revalidatePath("/(account)/student/courses/[courseId]", "page");
  return { status: "success", message: result.data ? "Course saved." : "Course removed from saved courses." };
}

export async function enrollInCourse(_previous: CourseActionState, form: FormData): Promise<CourseActionState> {
  const result = await runCourseMutation("student", courseForm.extend({ version_id: z.uuid() }), form,
    "Select an available course version to enroll.", refreshCourse,
    (client, input) => client.rpc("enroll_in_course", {
      p_course_id: input.course_id,
      p_expected_version_id: input.version_id,
    }));
  if (result.status === "error") return result;
  const enrolledCourse = z.object({ course_id: z.uuid() });
  const envelope = z.union([enrolledCourse, z.tuple([enrolledCourse]).transform(([row]) => row)]);
  const enrollment = envelope.safeParse(result.data);
  if (!enrollment.success) {
    return actionFailure("UNAVAILABLE", "Enrollment could not be confirmed. Reload to check your course.");
  }
  revalidatePath("/student");
  revalidatePath("/student/courses");
  revalidatePath("/(account)/student/courses/[courseId]", "page");
  redirect(`/student/courses/${enrollment.data.course_id}/learn`);
}
