"use server";

import { z } from "zod";
import { readCourseAccess } from "@/src/features/accounts/access/queries/read-course-access.server";
import { actionFailure } from "../../shared/mutations/course-mutation.server";
import { readAllCourseData, readCourseData } from "../../shared/queries/course-reads.server";
import type { CourseActionState } from "../../shared/types/action-state";

type CoursePreviewResult = Extract<CourseActionState, { status: "error" }> | {
  status: "success";
  title: string | null;
  lessons: Array<{ id: string; title: string | null; body_markdown: string | null; required_for_completion: boolean | null }>;
};

const previewVersion = z.object({
  title: z.string().nullable(),
  format: z.enum(["text", "video"]),
  published_at: z.string().nullable(),
  owner_course: z.object({ professor_id: z.uuid() }).nullable(),
}).nullable();

export async function readCoursePreview(versionId: string): Promise<CoursePreviewResult> {
  if (!z.uuid().safeParse(versionId).success) return actionFailure("INVALID_INPUT", "Choose a valid course draft.");
  try {
    const access = await readCourseAccess("professor");
    if (!access) return actionFailure("PERMISSION_DENIED", "Sign in as the professor who owns this draft.");
    const { client, userId } = access;
    const course = previewVersion.parse(readCourseData(await client.from("course_versions")
      .select("title, format, published_at, owner_course:courses!course_versions_course_id_fkey(professor_id)")
      .eq("id", versionId).maybeSingle()));
    if (course?.owner_course?.professor_id !== userId || course.format !== "text" || course.published_at !== null) {
      return actionFailure("PERMISSION_DENIED", "This text course draft is unavailable for preview.");
    }
    const lessons = await readAllCourseData((first, last) => client.from("lessons")
      .select("id, title, body_markdown, required_for_completion", { count: "exact" })
      .eq("course_version_id", versionId).order("position").range(first, last));
    return { status: "success", title: course.title, lessons };
  } catch {
    return actionFailure("UNAVAILABLE", "The saved draft could not be loaded. Return to the editor and try previewing again.");
  }
}
