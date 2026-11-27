"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { PATHS } from "@/src/config/paths";
import type { CourseActionState } from "../../shared/types/action-state";
import { actionFailure, readSavedId, runCourseMutation } from "../../shared/mutations/course-mutation.server";
import { revisionForm } from "../schemas/revise-course.schema";

export async function reviseCourse(
  _previous: CourseActionState, form: FormData,
): Promise<CourseActionState> {
  const result = await runCourseMutation("professor", revisionForm, form,
    "Select a published course to start a revision.", "The published version has changed. Open the latest course before making changes.",
    (client, input) => client.rpc("revise_course", {
      p_course_id: input.course_id,
      p_expected_published_version_id: input.published_version_id,
    }));
  if (result.status === "error") return result;
  const id = readSavedId(result.data);
  if (!id) return actionFailure("UNAVAILABLE", "Revision creation could not be confirmed. Check your course workspace.");
  revalidatePath(PATHS.PROFESSOR.HOME);
  redirect(PATHS.PROFESSOR.COURSE(id));
}
