"use server";

import { revalidatePath } from "next/cache";
import { PAGE_PATTERNS } from "@/src/config/page-patterns";
import { PATHS } from "@/src/config/paths";
import type { CourseActionState } from "../../shared/types/action-state";
import { runCourseMutation } from "../../shared/mutations/course-mutation.server";
import { courseTreeVersionForm } from "../schemas/course-tree-version.schema";
import { loadLatestDraft } from "./draft-messages";

export async function deleteCourseDraft(
  _previous: CourseActionState, form: FormData,
): Promise<CourseActionState> {
  const result = await runCourseMutation("professor", courseTreeVersionForm, form,
    "This course draft could not be deleted.", loadLatestDraft,
    (client, input) => client.rpc("delete_course_draft", {
      p_version_id: input.version_id,
      p_expected_revision: input.draft_revision,
      p_expected_assessment_revisions: input.assessment_revisions,
    }));
  if (result.status === "error") return result;
  revalidatePath(PATHS.PROFESSOR.HOME);
  revalidatePath(PAGE_PATTERNS.PROFESSOR.COURSE, "page");
  return { status: "success", message: "Draft deleted." };
}
