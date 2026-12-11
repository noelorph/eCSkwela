"use server";

import { revalidatePath } from "next/cache";
import { PATHS } from "@/src/config/paths";
import type { CourseActionState } from "../../shared/types/action-state";
import { actionFailure, readSavedId, runCourseMutation } from "../../shared/mutations/course-mutation.server";
import { createCourseForm } from "../schemas/create-course-draft.schema";

type CourseCreationResult =
  | Extract<CourseActionState, { status: "error" }>
  | { status: "success"; version_id: string };

export async function createCourseDraft(form: FormData): Promise<CourseCreationResult> {
  const result = await runCourseMutation("professor", createCourseForm, form,
    "Enter a working title and choose a course format.",
    "The previous creation request is no longer available. Select Create draft to start a new draft.",
    (client, input) => client.rpc("create_course_draft", {
      p_title: input.title,
      p_format: input.format,
      p_request_key: input.request_key,
    }));
  if (result.status === "error") return result;
  const id = readSavedId(result.data);
  if (!id) return actionFailure("UNAVAILABLE", "Draft creation could not be confirmed. Try again to recover the draft.");
  revalidatePath(PATHS.PROFESSOR.HOME);
  return { status: "success", version_id: id };
}
