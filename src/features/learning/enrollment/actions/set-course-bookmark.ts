"use server";

import { revalidatePath } from "next/cache";
import { PAGE_PATTERNS } from "@/src/config/page-patterns";
import { PATHS } from "@/src/config/paths";
import { runCourseMutation } from "@/src/features/courses/shared/mutations/course-mutation.server";
import type { CourseActionState } from "@/src/features/courses/shared/types/action-state";
import { courseChangedMessage } from "../../shared/course-change-message";
import { setCourseBookmarkSchema } from "../schemas/set-course-bookmark.schema";

export async function setCourseBookmark(_previous: CourseActionState, form: FormData): Promise<CourseActionState> {
  const result = await runCourseMutation(
    "student",
    setCourseBookmarkSchema,
    form,
    "Check the course bookmark and try again.",
    courseChangedMessage,
    (client, input) => client.rpc("set_course_bookmark", {
      p_course_id: input.course_id,
      p_saved: input.saved,
    }),
  );
  if (result.status === "error") return result;

  revalidatePath(PATHS.STUDENT.HOME);
  revalidatePath(PATHS.STUDENT.COURSES);
  revalidatePath(PAGE_PATTERNS.STUDENT.COURSE, "page");
  return { status: "success", message: result.data ? "Course saved." : "Course removed from saved courses." };
}
