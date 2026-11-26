"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { deleteCourseAssessment, reviewCourseAssessment, saveAssessmentDraftChanges } from "./draft-changes";
import type { CourseActionState } from "@/src/features/courses/action-state";
import { actionFailure, readSavedId, runCourseMutation } from "@/src/features/courses/course-mutation";
import { loadLatestDraft, draftVersionForm } from "@/src/features/courses/authoring/draft-version-form";
import { assessmentDraftForm, assessmentVersionForm } from "../schemas/assessment-draft.schema";

const createAssessmentForm = draftVersionForm.extend({ request_key: z.uuid() });

type AssessmentCreationResult =
  | Extract<CourseActionState, { status: "error" }>
  | { status: "success"; message: string; assessment_id: string };

export async function createAssessmentDraft(
  _previous: CourseActionState, form: FormData,
): Promise<AssessmentCreationResult> {
  const result = await runCourseMutation("professor", createAssessmentForm, form,
    "Select a current course draft before adding an assessment.",
    "The course or assessment draft has changed. Reload before adding another assessment.",
    (client, input) => client.rpc("create_assessment_draft", {
      p_course_version_id: input.version_id,
      p_expected_revision: input.draft_revision,
      p_request_key: input.request_key,
    }));
  if (result.status === "error") return result;
  const id = readSavedId(result.data);
  if (!id) return actionFailure("UNAVAILABLE", "Assessment creation could not be confirmed. Try again to recover the draft.");
  revalidatePath("/professor");
  revalidatePath("/professor/courses/[versionId]", "page");
  return { status: "success", message: "Assessment draft added.", assessment_id: id };
}

export async function saveAssessmentDraft(
  _previous: CourseActionState, form: FormData,
): Promise<CourseActionState> {
  const result = await runCourseMutation("professor", assessmentDraftForm, form,
    "Check the assessment, answer options and policy fields.", loadLatestDraft, saveAssessmentDraftChanges);
  if (result.status === "error") return result;
  revalidatePath("/professor");
  revalidatePath("/professor/courses/[versionId]", "page");
  return { status: "success", message: "Assessment saved." };
}

export async function deleteAssessmentDraft(
  _previous: CourseActionState, form: FormData,
): Promise<CourseActionState> {
  const result = await runCourseMutation("professor", assessmentVersionForm, form,
    "This assessment draft could not be deleted.", loadLatestDraft, deleteCourseAssessment);
  if (result.status === "error") return result;
  revalidatePath("/professor");
  revalidatePath("/professor/courses/[versionId]", "page");
  return { status: "success", message: "Assessment draft deleted." };
}

export async function reviewAssessmentDraft(
  _previous: CourseActionState, form: FormData,
): Promise<CourseActionState> {
  const result = await runCourseMutation("professor", assessmentVersionForm, form,
    "Complete the question, correct answer and assessment policies before confirming review.", loadLatestDraft,
    reviewCourseAssessment);
  if (result.status === "error") return result;
  revalidatePath("/professor/courses/[versionId]", "page");
  return { status: "success", message: "Assessment review confirmed." };
}
