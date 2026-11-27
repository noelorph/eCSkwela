"use server";

import { revalidatePath } from "next/cache";
import type { CourseActionState } from "@/src/features/courses/shared/types/action-state";
import { runCourseMutation } from "@/src/features/courses/shared/mutations/course-mutation.server";
import { courseChangedMessage } from "../../shared/course-change-message";
import { confirmLessonSchema } from "../schemas/confirm-lesson.schema";

export async function confirmLesson(_previous: CourseActionState, form: FormData): Promise<CourseActionState> {
  const result = await runCourseMutation(
    "student",
    confirmLessonSchema,
    form,
    "Select a lesson in this enrollment.",
    courseChangedMessage,
    (client, input) => client.rpc("confirm_lesson", {
      p_enrollment_id: input.enrollment_id,
      p_lesson_id: input.lesson_id,
    }),
  );
  if (result.status === "error") return result;
  revalidatePath("/student");
  revalidatePath("/(account)/student/courses/[courseId]", "page");
  revalidatePath("/(account)/student/courses/[courseId]/learn", "page");
  revalidatePath("/(account)/student/courses/[courseId]/progress", "page");
  return { status: "success", message: "Lesson marked complete." };
}
