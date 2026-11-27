"use server";

import { revalidatePath } from "next/cache";
import { PAGE_PATTERNS } from "@/src/config/page-patterns";
import type { CourseActionState } from "../../shared/types/action-state";
import { runCourseMutation } from "../../shared/mutations/course-mutation.server";
import { draftVersionForm } from "../schemas/draft-version.schema";
import { loadLatestDraft } from "./draft-messages";

export async function reviewCourseDraft(
  _previous: CourseActionState, form: FormData,
): Promise<CourseActionState> {
  const result = await runCourseMutation("professor", draftVersionForm, form,
    "Save the course title, summary and complete lessons before confirming review.", loadLatestDraft,
    (client, input) => client.rpc("review_course_draft", {
      p_version_id: input.version_id,
      p_expected_revision: input.draft_revision,
    }));
  if (result.status === "error") return result;
  revalidatePath(PAGE_PATTERNS.PROFESSOR.COURSE, "page");
  return { status: "success", message: "Course review confirmed." };
}
