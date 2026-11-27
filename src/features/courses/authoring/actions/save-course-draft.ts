"use server";

import { revalidatePath } from "next/cache";
import type { CourseActionState } from "../../action-state";
import { runCourseMutation } from "../../course-mutation";
import { saveCourseDraftChanges } from "../mutations/save-course-draft.server";
import { courseDraftForm } from "../schemas/course-draft.schema";
import { loadLatestDraft } from "./draft-messages";

export async function saveCourseDraft(
  _previous: CourseActionState, form: FormData,
): Promise<CourseActionState> {
  const result = await runCourseMutation("professor", courseDraftForm, form,
    "Check the course and lesson fields.", loadLatestDraft, saveCourseDraftChanges);
  if (result.status === "error") return result;
  revalidatePath("/professor");
  revalidatePath("/professor/courses/[versionId]", "page");
  return { status: "success", message: "Draft saved." };
}
