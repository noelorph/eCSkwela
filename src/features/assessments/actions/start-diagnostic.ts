"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { PATHS } from "@/src/config/paths";
import type { CourseActionState } from "@/src/features/courses/shared/types/action-state";
import { readSavedId, runCourseMutation, unconfirmedCourseAction } from "@/src/features/courses/shared/mutations/course-mutation.server";
import { startDiagnosticForm } from "../schemas/start-diagnostic.schema";

export async function startDiagnostic(_previous: CourseActionState, form: FormData): Promise<CourseActionState> {
  const result = await runCourseMutation("student", startDiagnosticForm, form,
    "New diagnostic attempts are currently unavailable.", "The diagnostic has changed. Reload its overview to try again.",
    (client, input) => client.rpc("start_assessment_attempt", { p_version_id: input.version_id }));
  if (result.status === "error") return result;
  const id = readSavedId(result.data);
  if (!id) return unconfirmedCourseAction("Diagnostic start could not be confirmed. Reload its overview to resume.");
  revalidatePath(PATHS.STUDENT.DIAGNOSTIC);
  redirect(PATHS.STUDENT.ATTEMPT(id));
}
