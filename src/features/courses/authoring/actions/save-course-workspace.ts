"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { PAGE_PATTERNS } from "@/src/config/page-patterns";
import { PATHS } from "@/src/config/paths";
import { assessmentDraftChanges } from "@/src/features/assessments/mutations/assessment-draft.server";
import { attemptLimit, draftQuestions, passingPercentage } from "@/src/features/assessments/schemas/assessment-draft.schema";
import { feedbackPolicy } from "@/src/features/assessments/schemas/assessment-policy.schema";
import { actionFailure, runCourseMutation } from "../../shared/mutations/course-mutation.server";
import { distinctIds, explicitBoolean } from "../../shared/schemas/course-form-fields";
import type { CourseActionState } from "../../shared/types/action-state";
import { courseDraftChanges } from "../mutations/save-course-draft.server";
import { draftLessons } from "../schemas/course-draft.schema";
import { COURSE_WORKSPACE_TOO_LARGE, courseWorkspaceFitsSave } from "../schemas/course-workspace-limit";

const revision = z.number().int().min(1).max(2_147_483_647);
const revisions = z.record(z.uuid(), revision);
const workspace = z.object({
  professor_id: z.uuid(),
  request_key: z.uuid(),
  version_id: z.uuid().nullable(),
  draft_revision: revision.nullable(),
  format: z.enum(["text", "video"]),
  course: z.object({
    title: z.string().trim(),
    summary: z.string().trim(),
    lessons: draftLessons,
    lesson_confirmation: z.enum(["", "student"]),
    prerequisite_course_ids: distinctIds.optional(),
    topic_ids: distinctIds,
    specialisation_ids: distinctIds,
  }).nullable(),
  assessment_revisions: revisions,
  assessments: z.array(z.object({
    id: z.uuid(),
    title: z.string().trim(),
    questions: draftQuestions,
    passing_percentage: passingPercentage,
    attempt_limit: z.union([z.enum(["", "unlimited"]), attemptLimit]),
    feedback: z.string().pipe(z.union([z.literal(""), feedbackPolicy])),
    assessment_required: z.string().pipe(z.union([z.literal(""), explicitBoolean])),
  })),
  deleted_assessment_ids: distinctIds,
  applied_proposal_ids: z.array(z.uuid()).max(250).refine((ids) => new Set(ids).size === ids.length).optional(),
}).superRefine((input, context) => {
  if (input.version_id === null && !input.course?.title) {
    context.addIssue({ code: "custom", path: ["course", "title"], message: "Enter a working title." });
  }
  if ((input.version_id === null) !== (input.draft_revision === null)) {
    context.addIssue({ code: "custom", path: ["draft_revision"], message: "Choose a valid draft revision." });
  }
  const assessmentIds = input.assessments.map(({ id }) => id).concat(input.deleted_assessment_ids);
  if (new Set(assessmentIds).size !== assessmentIds.length) {
    context.addIssue({ code: "custom", path: ["assessments"], message: "Each assessment must have a distinct identifier." });
  }
});

const receipt = z.object({
  version_id: z.uuid(),
  draft_revision: revision,
  assessment_revisions: revisions,
  assessment_ids: z.record(z.uuid(), z.uuid()),
  saved_proposal_ids: z.array(z.uuid()).optional(),
});

export type CourseWorkspaceSaveInput = z.input<typeof workspace>;
export type CourseWorkspaceSaveResult =
  | Extract<CourseActionState, { status: "error" }>
  | { status: "success"; message: string } & z.infer<typeof receipt>;

const retryMessage = "The save could not be confirmed. Retry Save draft to recover the result.";

export async function saveCourseWorkspace(input: CourseWorkspaceSaveInput): Promise<CourseWorkspaceSaveResult> {
  if (!courseWorkspaceFitsSave(input)) return actionFailure("INVALID_INPUT", COURSE_WORKSPACE_TOO_LARGE);
  const result = await runCourseMutation("professor", workspace, input,
    "Check the course, lesson, and assessment fields.",
    "The saved draft has changed. Your working copy is still in this tab. Open the saved draft in a separate tab to compare.",
    (client, { request_key, version_id, draft_revision, format, course, assessment_revisions, assessments, deleted_assessment_ids, applied_proposal_ids }) => client.rpc("save_course_workspace", {
      p_request_key: request_key,
      p_workspace: {
        version_id,
        draft_revision,
        format,
        course: course && courseDraftChanges(course),
        assessment_revisions,
        assessments: assessments.map(({ id, ...fields }) => ({ id, changes: assessmentDraftChanges(fields) })),
        deleted_assessment_ids,
        ...(applied_proposal_ids === undefined ? {} : { applied_proposal_ids }),
      },
    }), {
      expectedUserId: (validated) => validated.professor_id,
      fieldPath: ([section, fieldOrIndex, assessmentField]) => {
        if (section === "course" && typeof fieldOrIndex === "string") return `course.${fieldOrIndex}`;
        if (section === "assessments" && typeof fieldOrIndex === "number" && typeof assessmentField === "string") {
          const id = z.uuid().safeParse(input.assessments?.[fieldOrIndex]?.id);
          if (id.success) return `assessments.${id.data}.${assessmentField}`;
        }
        return String(section);
      },
    });
  if (result.status === "error") {
    return result.code === "UNAVAILABLE" ? { ...result, message: retryMessage, recovery: undefined } : result;
  }
  const confirmed = receipt.safeParse(result.data);
  if (!confirmed.success) return actionFailure("UNAVAILABLE", retryMessage);
  revalidatePath(PATHS.PROFESSOR.HOME);
  revalidatePath(PAGE_PATTERNS.PROFESSOR.COURSE, "page");
  return { status: "success", message: "Draft saved.", ...confirmed.data };
}
