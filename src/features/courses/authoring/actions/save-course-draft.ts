"use server";

import { revalidatePath } from "next/cache";
import { PAGE_PATTERNS } from "@/src/config/page-patterns";
import { PATHS } from "@/src/config/paths";
import type { CourseActionState } from "../../shared/types/action-state";
import { runCourseMutation } from "../../shared/mutations/course-mutation.server";
import { saveCourseDraftChanges } from "../mutations/save-course-draft.server";
import { courseDraftForm } from "../schemas/course-draft.schema";
import { loadLatestDraft } from "./draft-messages";

export async function saveCourseDraft(
  _previous: CourseActionState, form: FormData,
): Promise<CourseActionState> {
  const result = await runCourseMutation("professor", courseDraftForm, form,
    "Check the course and lesson fields.", loadLatestDraft, saveCourseDraftChanges);
  if (result.status === "error") return result;
  revalidatePath(PATHS.PROFESSOR.HOME);
  revalidatePath(PAGE_PATTERNS.PROFESSOR.COURSE, "page");
  return { status: "success", message: "Draft saved." };
}
