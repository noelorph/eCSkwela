"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { CourseActionState } from "@/src/features/courses/action-state";
import { runCourseMutation } from "@/src/features/courses/course-mutation";
import { refreshCourse, enrollmentForm } from "@/src/features/learning/enrollment/enrollment-form";

export async function confirmLesson(_previous: CourseActionState, form: FormData): Promise<CourseActionState> {
  const result = await runCourseMutation("student", enrollmentForm.extend({ lesson_id: z.uuid() }), form,
    "Select a lesson in this enrollment.", refreshCourse,
    (client, input) => client.rpc("confirm_lesson", { p_enrollment_id: input.enrollment_id, p_lesson_id: input.lesson_id }));
  if (result.status === "error") return result;
  revalidatePath("/student");
  revalidatePath("/(account)/student/courses/[courseId]", "page");
  revalidatePath("/(account)/student/courses/[courseId]/learn", "page");
  revalidatePath("/(account)/student/courses/[courseId]/progress", "page");
  return { status: "success", message: "Lesson marked complete." };
}
