"use server";

import { revalidatePath } from "next/cache";
import { PAGE_PATTERNS } from "@/src/config/page-patterns";
import { PATHS } from "@/src/config/paths";
import type { CourseActionState } from "../../shared/types/action-state";
import { runCourseMutation } from "../../shared/mutations/course-mutation.server";
import { courseTreeVersionForm } from "../schemas/course-tree-version.schema";
import { loadLatestDraft } from "./draft-messages";

export async function publishCourse(
  _previous: CourseActionState, form: FormData,
): Promise<CourseActionState> {
  const result = await runCourseMutation("professor", courseTreeVersionForm, form,
    "Complete the policies and confirm the course and assessment reviews before publishing.", loadLatestDraft,
    (client, input) => client.rpc("publish_course", {
      p_version_id: input.version_id,
      p_expected_revision: input.draft_revision,
      p_expected_assessment_revisions: input.assessment_revisions,
    }));
  if (result.status === "error") return result;
  revalidatePath(PATHS.PROFESSOR.HOME);
  revalidatePath(PAGE_PATTERNS.PROFESSOR.COURSE, "page");
  revalidatePath(PATHS.STUDENT.COURSES);
  return { status: "success", message: "Course published." };
}
