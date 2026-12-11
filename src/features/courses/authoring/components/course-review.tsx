import type { EditorLocation, WorkingCopy, WorkspaceCourseFields } from "./course-working-copy";
import { assessmentPolicyReady, questionMissingFields, type AssessmentFields } from "@/src/features/assessments/components/assessment-editor";
import { EditorChoices, EditorSelect } from "./editor-fields";
import { SubmitButton } from "@/src/components/ui/submit-button";
import text from "@/src/components/ui/text.module.css";
import { EditorLayout } from "./editor-layout";
import layout from "./editor-layout.module.css";
import { formClasses } from "@/src/components/ui/field";

export type EditorTab = EditorLocation["tab"];

export type EditorDestination = { detailsField: "course-title" | "course-summary" } | {
  tab: EditorTab;
  assessmentId?: string;
  questionId?: string;
  lessonId?: string;
  focusId?: string;
};

export interface ReviewAssessment {
  id: string;
  fields: AssessmentFields;
  reviewed: boolean;
}

type Check = { id: string; label: string; complete: boolean; destination: EditorDestination; context?: string };

const requirementOptions = { true: "Required", false: "Optional" };
const lessonRequirementId = (index: number) => index === 0 ? "lesson-required" : `lesson-required-${index + 1}`;
const videoRequirements = [
  { field: "video_file_id", label: "Add MP4 video", focusId: "lesson-video" },
  { field: "caption_file_id", label: "Add WebVTT captions", focusId: "lesson-caption" },
  { field: "transcript_markdown", label: "Write descriptive transcript", focusId: "lesson-transcript" },
] as const;

export function CourseReview({
  course, format, assessments, courseReviewed, lessonRequirementsSet, selectedMedia, prerequisites,
  hasUnavailablePrerequisites, prerequisiteError, onPrerequisiteChange, onLessonRequirementChange,
  onResolve, act, pending, dirty, canEdit, checklistOpen, onToggleChecklist,
}: {
  course: WorkspaceCourseFields;
  format: WorkingCopy["format"];
  assessments: readonly ReviewAssessment[];
  courseReviewed: boolean;
  lessonRequirementsSet: boolean;
  selectedMedia: WorkingCopy["files"];
  prerequisites: ReadonlyArray<{ id: string; name: string }>;
  hasUnavailablePrerequisites: boolean;
  prerequisiteError?: string;
  onPrerequisiteChange: (value: string[]) => void;
  onLessonRequirementChange: (id: string, value: boolean | null) => void;
  onResolve: (destination: EditorDestination, opener: HTMLElement) => void;
  checklistOpen: boolean;
  onToggleChecklist: () => void;
  act: (form: FormData) => void;
  pending: boolean;
  dirty: boolean;
  canEdit: boolean;
}) {
  const { lessons, prerequisite_course_ids } = course;
  const incompleteLesson = lessons.find((lesson) => !lesson.title?.trim() ||
    (format === "text" && !lesson.body_markdown?.trim()));
  const missingDetailId = !course.title?.trim() ? "course-title" : !course.summary?.trim() ? "course-summary" : null;
  const hasCourseContent = !missingDetailId && lessons.length > 0 && !incompleteLesson;
  const firstLessonControl = format === "text" ? "write-first-lesson" : "lesson-title";
  const contentDestination: EditorDestination = missingDetailId
    ? { detailsField: missingDetailId }
    : incompleteLesson
      ? { tab: "Lessons", lessonId: incompleteLesson.id, focusId: incompleteLesson.title?.trim() ? "lesson-body" : "lesson-title" }
      : { tab: "Lessons", focusId: firstLessonControl };
  const missingRequirement = Math.max(0, lessons.findIndex(({ required_for_completion }) => required_for_completion === null));
  const requirementDestination: EditorDestination = lessons.length > 0
    ? { tab: "Review", focusId: lessonRequirementId(missingRequirement) }
    : { tab: "Lessons", focusId: firstLessonControl };
  const videoChecks: Check[] = format === "video" ? lessons.flatMap((lesson, index) =>
    videoRequirements.map(({ field, label, focusId }) => ({
      id: `${lesson.id}-${field}`,
      label,
      complete: Boolean(lesson[field]?.trim() || (field === "video_file_id" && selectedMedia[lesson.id]?.video) ||
        (field === "caption_file_id" && selectedMedia[lesson.id]?.caption)),
      destination: { tab: "Lessons", lessonId: lesson.id, focusId },
      context: lessons.length > 1 ? `${index + 1}. ${lesson.title?.trim() || "Untitled lesson"}` : undefined,
    })),
  ) : [];
  const incompleteVideo = videoChecks.find(({ complete }) => !complete);
  const hasPrerequisiteIssue = hasUnavailablePrerequisites || Boolean(prerequisiteError);
  const canReviewCourse = !dirty && hasCourseContent && lessonRequirementsSet &&
    !incompleteVideo && !hasPrerequisiteIssue && !courseReviewed;
  const courseChecks: Check[] = [
    { id: "content", complete: hasCourseContent, label: "Complete the course details and lessons", destination: contentDestination },
    ...videoChecks,
    { id: "requirements", complete: lessonRequirementsSet, label: "Set the lesson requirements", destination: requirementDestination },
    { id: "prerequisites", complete: !hasPrerequisiteIssue, label: "Check course prerequisites", destination: { tab: "Review", focusId: "course-prerequisites" } },
    {
      id: "course-review", complete: courseReviewed, label: "Review the course draft",
      destination: !hasCourseContent ? contentDestination :
        incompleteVideo?.destination ?? (!lessonRequirementsSet ? requirementDestination :
          { tab: "Review", focusId: dirty ? "save-course-workspace" : hasPrerequisiteIssue ? "course-prerequisites" : "confirm-course-review" }),
    },
  ];
  const assessmentChecks: Check[] = assessments.length === 0 ? [{
    id: "add-assessment-check", complete: false, label: "Set assessment policies and confirm assessment review",
    destination: { tab: "Assessments", focusId: "add-assessment" },
  }] : assessments.flatMap((assessment, index) => {
    const { fields } = assessment;
    const policyReady = assessmentPolicyReady(fields);
    const incompleteQuestion = fields.questions.find((question) => questionMissingFields(question).length > 0);
    const assessmentName = fields.title || `Untitled assessment ${index + 1}`;
    const assessmentId = assessment.id;
    return [
      { id: `${assessmentId}-policy`, context: assessmentName, complete: policyReady, label: "Set assessment policies",
        destination: { tab: "Assessments", assessmentId, focusId: "assessment-policies" } },
      {
        id: `${assessmentId}-review`, context: assessmentName,
        complete: assessment.reviewed, label: "Confirm assessment review",
        destination: {
          tab: "Assessments", assessmentId, questionId: incompleteQuestion?.id,
          focusId: !fields.title.trim() ? "assessment-title" : !fields.questions.length || incompleteQuestion
            ? "question-editor-heading" : !policyReady ? "assessment-policies" : "confirm-assessment-review",
        },
      },
    ];
  });
  const checklist = [...courseChecks, ...assessmentChecks];
  const canPublish = !dirty && assessments.length > 0 && checklist.every(({ complete }) => complete);

  const completeCount = checklist.filter(({ complete }) => complete).length;
  const checklistRows = (
    <ul className={layout.rows}>
      {checklist.map(({ id, label, complete, destination, context }) => {
        const status = complete ? "Complete" : id === "prerequisites" ? "Needs attention" : "Needed";
        return (
          <li key={id} className={layout.row}>
            <div className="flex items-baseline gap-2">
              <span aria-hidden="true" className={complete ? "text-success" : "text-warning"}>{complete ? "✓" : "○"}</span>
              <div className="min-w-0 flex-1">
                {complete ? <p className="pt-2 text-sm">{label}</p> : (
                  <button className={`${text.textLink} ${layout.rowControl}`} type="button"
                    aria-describedby={`check-${id}-status`}
                    disabled={pending} onClick={(event) => onResolve(destination, event.currentTarget)}>{label}</button>
                )}
                <p id={`check-${id}-status`} className={`pb-2 text-xs ${complete ? "text-success" : "text-warning"}`}>
                  {status}{context && ` · ${context}`}
                </p>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );

  return (
    <EditorLayout companion={{
      id: "publication-checklist", title: "Publication checklist", summary: `${completeCount} of ${checklist.length} complete`,
      open: checklistOpen, onToggle: onToggleChecklist, children: checklistRows,
    }}>
      <form action={act} className={formClasses.form}>
        <fieldset disabled={!canEdit} className="grid min-w-0 gap-3">
          <legend className="mb-2 text-lg font-semibold">Lesson requirements</legend>
          {lessons.length === 0 ? <p>Add a lesson to set its requirement.</p> : (
            <ol className="grid gap-3">
              {lessons.map(({ id, title, required_for_completion }, index) => (
                <li key={id} className="min-w-0 border-b border-border pb-3">
                  <fieldset className="grid min-w-0 gap-2">
                    <legend className="font-semibold [overflow-wrap:anywhere]">{index + 1}. {title || "Untitled lesson"}</legend>
                    <EditorSelect id={lessonRequirementId(index)} label="Required or optional"
                      value={required_for_completion === null ? "" : String(required_for_completion)} options={requirementOptions}
                      onChange={(value) => onLessonRequirementChange(id, value === "" ? null : value === "true")} />
                  </fieldset>
                </li>
              ))}
            </ol>
          )}
        </fieldset>
        <fieldset disabled={!canEdit} className="min-w-0" aria-describedby={hasPrerequisiteIssue ? "prerequisite-error" : undefined}>
          <legend id="course-prerequisites" tabIndex={-1} aria-describedby={hasPrerequisiteIssue ? "prerequisite-error" : undefined}
            className="mb-2 text-lg font-semibold">Prerequisites</legend>
          {hasPrerequisiteIssue && <p id="prerequisite-error" className="mb-2 text-sm text-warning">
            {prerequisiteError ?? "Remove unavailable prerequisites before publishing."}
          </p>}
          <EditorChoices label="Courses required before completion" choices={prerequisites} selected={prerequisite_course_ids}
            empty="No other published courses are available." onChange={onPrerequisiteChange} />
        </fieldset>
        <div className="flex flex-wrap gap-2 border-t border-border pt-4">
          <SubmitButton id="confirm-course-review" name="intent" value="review-course" pendingMessage="Confirming course review"
            disabled={pending || !canReviewCourse}>Confirm course review</SubmitButton>
          <SubmitButton variant="primary" name="intent" value="publish" pendingMessage="Publishing course"
            disabled={pending || !canPublish}>Publish</SubmitButton>
        </div>
      </form>
    </EditorLayout>
  );
}
