import { z } from "zod";
import type { CourseWorkspaceSaveInput } from "../actions/save-course-workspace";
import type { CourseActionState } from "@/src/features/courses/shared/types/action-state";
import type { RevisionField, RevisionFields, RevisionProposal } from "../generation/revision-contract";
import { draftLesson } from "../schemas/draft-lesson.schema";
import { draftQuestion } from "@/src/features/assessments/schemas/draft-question.schema";

export const courseDetails = z.object({
  title: z.string(),
  summary: z.string(),
  topic_ids: z.array(z.uuid()),
  specialisation_ids: z.array(z.uuid()),
});
export type CourseDetails = z.infer<typeof courseDetails>;

const courseFields = courseDetails.extend({
  lessons: z.array(draftLesson.extend({ title: z.string().nullable() })),
  lesson_confirmation: z.enum(["", "student"]),
  prerequisite_course_ids: z.array(z.uuid()),
});
const revision = z.number().int().positive();
const workspaceFields = z.object({
  format: z.enum(["text", "video"]),
  version_id: z.uuid().nullable(),
  draft_revision: revision.nullable(),
  assessment_revisions: z.record(z.uuid(), revision),
  course: courseFields.nullable(),
  assessments: z.array(z.object({
    id: z.uuid(),
    title: z.string(),
    questions: z.array(draftQuestion),
    passing_percentage: z.string(),
    attempt_limit: z.string(),
    feedback: z.string(),
    assessment_required: z.string(),
  })),
  deleted_assessment_ids: z.array(z.uuid()),
});
const fileSelection = z.object({ name: z.string(), uploadedId: z.uuid().optional() });
const editorLocation = z.object({
  tab: z.enum(["Lessons", "Upload and extract text", "Assessments", "Review"]),
  lessonId: z.uuid().optional(),
  assessmentId: z.uuid().optional(),
  questionId: z.uuid().optional(),
});
const workingCopy = workspaceFields.extend({
  files: z.record(z.uuid(), z.object({ video: fileSelection.optional(), caption: fileSelection.optional() })),
  location: editorLocation.optional(),
  applied_proposal_ids: z.array(z.uuid()).optional(),
  pending: z.object({ requestKey: z.uuid(), includePrerequisites: z.boolean() }).optional(),
});
const savedCopy = z.object({ savedVersionId: z.uuid(), location: editorLocation.optional() });
const storedCopy = z.union([workingCopy, savedCopy]);

type StoredCopy = z.infer<typeof storedCopy>;
export type EditorLocation = z.infer<typeof editorLocation>;
export type WorkingCopy = z.infer<typeof workingCopy>;
export type WorkspaceCourseFields = z.infer<typeof courseFields>;
export type SelectedMedia = WorkingCopy["files"][string];

const historyKey = "ecskwelaWorkingCopy";
const tabScopes = new Set<string>();

export function workingCopyKey(professorId: string, draftId: string): string {
  return `ecskwela:course-working-copy:${professorId}:${draftId}`;
}

export function parseWorkingCopy(raw: string | null): StoredCopy | null {
  try {
    const value: unknown = JSON.parse(raw ?? "null");
    if (!value || typeof value !== "object") return null;
    const parsed = storedCopy.safeParse(value);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function readWorkingCopy(key: string): StoredCopy | null {
  try {
    // A window opened with an opener may start with a copy of the opener's sessionStorage.
    if (window.opener && !tabScopes.has(key) && window.history.state?.[historyKey] !== key) return null;
    return parseWorkingCopy(window.sessionStorage.getItem(key));
  } catch {
    return null;
  }
}

export function writeWorkingCopy(key: string, copy: StoredCopy | null): boolean {
  try {
    if (copy) {
      window.sessionStorage.setItem(key, JSON.stringify(copy));
      tabScopes.add(key);
      markWorkingCopyEntry(key);
    } else {
      window.sessionStorage.removeItem(key);
    }
    return true;
  } catch {
    return false;
  }
}

export function markWorkingCopyEntry(key: string): void {
  if (!window.opener || !tabScopes.has(key) || window.history.state?.[historyKey] === key) return;
  window.history.replaceState({ ...window.history.state, [historyKey]: key }, "");
}

export function courseWorkspaceSaveRequest(copy: WorkingCopy, professorId: string): CourseWorkspaceSaveInput | undefined {
  const { pending, format, version_id, draft_revision, course, assessment_revisions, assessments, deleted_assessment_ids } = copy;
  if (!pending) return undefined;
  const courseToSave: CourseWorkspaceSaveInput["course"] = course && { ...course };
  if (courseToSave && !pending.includePrerequisites) delete courseToSave.prerequisite_course_ids;
  return { request_key: pending.requestKey, professor_id: professorId, format, version_id, draft_revision, course: courseToSave,
    assessment_revisions, assessments, deleted_assessment_ids,
    ...(copy.applied_proposal_ids?.length ? { applied_proposal_ids: copy.applied_proposal_ids } : {}) };
}

export function keepPendingSave(
  code: Extract<CourseActionState, { status: "error" }>["code"],
  wasAlreadyPending: boolean,
): boolean {
  return code === "UNAVAILABLE" || (wasAlreadyPending && (code === "AUTHENTICATION_REQUIRED" || code === "PERMISSION_DENIED"));
}

export function firstSaveReceipt(
  result: { version_id: string; assessment_ids: Readonly<Record<string, string>> },
  location: EditorLocation,
): z.infer<typeof savedCopy> {
  return {
    savedVersionId: result.version_id,
    location: {
      ...location,
      assessmentId: location.assessmentId ? result.assessment_ids[location.assessmentId] ?? location.assessmentId : undefined,
    },
  };
}

function fieldValue(fields: RevisionFields, key: RevisionField): unknown {
  if ("title" in fields) {
    if (key === "title" || key === "body_markdown") return fields[key];
  } else if (key !== "title" && key !== "body_markdown") {
    return fields[key];
  }
}

export function revisionContextMatches(fields: RevisionFields, proposal: RevisionProposal): boolean {
  return [...proposal.dependsOn, ...proposal.changedFields].every((key) => {
    const before = fieldValue(proposal.before, key);
    return before !== undefined && JSON.stringify(fieldValue(fields, key)) === JSON.stringify(before);
  }) && proposal.changedFields.every((key) => fieldValue(proposal.after, key) !== undefined);
}

export function revisionPatch(proposal: RevisionProposal): Partial<RevisionFields> {
  return Object.fromEntries(proposal.changedFields.map((key) => [key, fieldValue(proposal.after, key)]));
}
