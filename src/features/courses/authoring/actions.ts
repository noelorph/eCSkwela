"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { CourseActionState } from "@/src/features/courses/action-state";
import { actionFailure, readSavedId, runCourseMutation } from "@/src/features/courses/course-mutation";
import { jsonFormField } from "@/src/features/courses/course-form-fields";
import { courseDraftForm, saveCourseDraftChanges } from "./draft-changes";
import { loadLatestDraft, draftVersionForm } from "./draft-version-form";

const createCourseForm = z.object({
  title: z.string().trim().optional(),
  format: z.enum(["text", "video"]),
  request_key: z.uuid(),
});

type CourseCreationResult =
  | Extract<CourseActionState, { status: "error" }>
  | { status: "success"; version_id: string };

const revisions = z.record(z.uuid(), z.number().int().min(1).max(2_147_483_647));

const courseTreeVersionForm = draftVersionForm.extend({
  assessment_revisions: jsonFormField(revisions),
});

const revisionForm = z.object({
  course_id: z.uuid(),
  published_version_id: z.uuid(),
});

export async function createCourseDraft(form: FormData): Promise<CourseCreationResult> {
  const result = await runCourseMutation("professor", createCourseForm, form,
    "Choose a valid course format.",
    "The previous creation request is no longer available. Choose a format to start a new draft.",
    (client, input) => client.rpc("create_course_draft", {
      p_title: input.title ?? "",
      p_format: input.format,
      p_request_key: input.request_key,
    }));
  if (result.status === "error") return result;
  const id = readSavedId(result.data);
  if (!id) return actionFailure("UNAVAILABLE", "Draft creation could not be confirmed. Try again to recover the draft.");
  revalidatePath("/professor");
  return { status: "success", version_id: id };
}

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
  revalidatePath("/professor");
  redirect(`/professor/courses/${id}`);
}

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
  revalidatePath("/professor");
  revalidatePath("/professor/courses/[versionId]", "page");
  return { status: "success", message: "Draft deleted." };
}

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
  revalidatePath("/professor/courses/[versionId]", "page");
  return { status: "success", message: "Course review confirmed." };
}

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
  revalidatePath("/professor");
  revalidatePath("/professor/courses/[versionId]", "page");
  revalidatePath("/student/courses");
  return { status: "success", message: "Course published." };
}
