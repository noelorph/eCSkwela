import type { readCourseDraft } from "../queries/get-course-draft.server";
import type { DraftLessonInput } from "../schemas/course-draft.schema";
import { assessmentPolicyReady, questionMissingFields, savedAssessmentFields } from "@/src/features/assessments/components/assessment-editor";
import { EditorChoices, EditorSelect } from "./editor-fields";
import { SubmitButton } from "@/src/components/ui/submit-button";
import text from "@/src/components/ui/text.module.css";
import { formClasses } from "@/src/components/ui/field";

type Draft = NonNullable<Awaited<ReturnType<typeof readCourseDraft>>>;
type Tab = "Lessons" | "Assessments" | "Review";

export interface EditorDestination {
  tab: Tab;
  assessmentId?: string;
  questionId?: string;
  lessonId?: string;
  focusId?: string;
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
  draft, editedLessons, prerequisites, prerequisiteIds, hasUnavailablePrerequisites, prerequisiteError, onPrerequisiteChange,
  onLessonRequirementChange, onResolve, act, pending, dirty, canSave,
}: {
  draft: Draft;
  editedLessons: readonly DraftLessonInput[];
  prerequisites: ReadonlyArray<{ id: string; name: string }>;
  prerequisiteIds: readonly string[];
  hasUnavailablePrerequisites: boolean;
  prerequisiteError?: string;
  onPrerequisiteChange: (value: string[]) => void;
  onLessonRequirementChange: (id: string, value: boolean | null) => void;
  onResolve: (destination: EditorDestination) => void;
  act: (form: FormData) => void;
  pending: boolean;
  dirty: boolean;
  canSave: boolean;
}) {
  const { course, lessons, assessments, publicationChecks } = draft;
  const incompleteLesson = lessons.find((lesson) => !lesson.title?.trim() ||
    (course.format === "text" && !lesson.body_markdown?.trim()));
  const hasCourseContent = Boolean(course.title?.trim() && course.summary?.trim() && lessons.length && !incompleteLesson);
  const contentDestination: EditorDestination = {
    tab: "Lessons",
    lessonId: incompleteLesson?.id,
    focusId: !course.title?.trim() ? "course-title" : !course.summary?.trim() ? "course-summary" :
      incompleteLesson?.title?.trim() ? "lesson-markdown" : "lesson-title",
  };
  const missingRequirement = Math.max(0, lessons.findIndex(({ required_for_completion }) => required_for_completion === null));
  const requirementDestination: EditorDestination = lessons.length > 0
    ? { tab: "Review", focusId: lessonRequirementId(missingRequirement) }
    : { tab: "Lessons", focusId: "lesson-title" };
  const videoChecks: Check[] = course.format === "video" ? lessons.flatMap((lesson, index) =>
    videoRequirements.map(({ field, label, focusId }) => ({
      id: `${lesson.id}-${field}`,
      label,
      complete: Boolean(lesson[field]?.trim()),
      destination: { tab: "Lessons", lessonId: lesson.id, focusId },
      context: lessons.length > 1 ? `${index + 1}. ${lesson.title?.trim() || "Untitled lesson"}` : undefined,
    })),
  ) : [];
  const incompleteVideo = videoChecks.find(({ complete }) => !complete);
  const hasPrerequisiteIssue = hasUnavailablePrerequisites || Boolean(prerequisiteError);
  const canReviewCourse = !dirty && hasCourseContent && publicationChecks.lessonRequirementsSet &&
    !incompleteVideo && !hasPrerequisiteIssue && !publicationChecks.courseReviewed;
  const courseChecks: Check[] = [
    { id: "content", complete: hasCourseContent, label: "Complete the course details and lessons", destination: contentDestination },
    ...videoChecks,
    { id: "requirements", complete: publicationChecks.lessonRequirementsSet, label: "Set the lesson requirements", destination: requirementDestination },
    { id: "prerequisites", complete: !hasPrerequisiteIssue, label: "Check course prerequisites", destination: { tab: "Review", focusId: "course-prerequisites" } },
    {
      id: "course-review", complete: publicationChecks.courseReviewed, label: "Review the course draft",
      destination: !hasCourseContent ? contentDestination :
        incompleteVideo?.destination ?? (!publicationChecks.lessonRequirementsSet ? requirementDestination :
          { tab: "Review", focusId: canSave ? "save-review-draft" : hasPrerequisiteIssue ? "course-prerequisites" : "confirm-course-review" }),
    },
  ];
  const assessmentChecks: Check[] = assessments.length === 0 ? [{
    id: "add-assessment-check", complete: false, label: "Set assessment policies and confirm assessment review",
    destination: { tab: "Assessments", focusId: "add-assessment" },
  }] : assessments.flatMap((assessment, index) => {
    const fields = savedAssessmentFields(assessment);
    const policyReady = assessmentPolicyReady(fields);
    const incompleteQuestion = fields.questions.find((question) => questionMissingFields(question).length > 0);
    const assessmentName = assessment.title || `Untitled assessment ${index + 1}`;
    const assessmentId = assessment.id;
    return [
      { id: `${assessmentId}-policy`, context: assessmentName, complete: policyReady, label: "Set assessment policies",
        destination: { tab: "Assessments", assessmentId, focusId: "assessment-policies" } },
      {
        id: `${assessmentId}-review`, context: assessmentName,
        complete: assessment.reviewed_revision === assessment.draft_revision, label: "Confirm assessment review",
        destination: {
          tab: "Assessments", assessmentId, questionId: incompleteQuestion?.id,
          focusId: !fields.title.trim() ? "assessment-title" : !fields.questions.length || incompleteQuestion
            ? "question-editor-heading" : !policyReady ? "assessment-policies" : "confirm-assessment-review",
        },
      },
    ];
  });
  const checklist = [...courseChecks, ...assessmentChecks];
  const canPublish = !dirty && publicationChecks.assessmentReviewComplete && checklist.every(({ complete }) => complete);

  return (
    <form action={act} className={formClasses.form}>
      <h2 className="text-xl font-semibold">Publication checklist</h2>
      <ul className="grid gap-2">
        {checklist.map(({ id, label, complete, destination, context }) => (
          <li key={id} className="flex flex-wrap items-center gap-x-2 rounded-lg bg-background px-3">
            <span className={complete ? "text-sm text-success" : "text-sm text-warning"}>
              {complete ? "Complete" : id === "prerequisites" ? "Needs attention" : "Needed"}
            </span>
            {complete ? <span className="py-2 [overflow-wrap:anywhere]">{label}</span> : (
              <button className={`${text.textLink} text-start [overflow-wrap:anywhere]`} type="button"
                aria-describedby={context ? `check-${id}-context` : undefined}
                disabled={pending} onClick={() => onResolve(destination)}>{label}</button>
            )}
            {context && <span id={`check-${id}-context`}
              className="min-w-0 py-2 text-sm text-muted-foreground [overflow-wrap:anywhere]">{context}</span>}
          </li>
        ))}
      </ul>
      <fieldset disabled={pending} className="grid min-w-0 gap-3">
        <legend className="mb-2 text-lg font-semibold">Lesson requirements</legend>
        {editedLessons.length === 0 ? <p>Save a lesson on the Lessons tab to set its requirement.</p> : (
          <ol className="grid gap-3 sm:grid-cols-2">
            {editedLessons.map(({ id, title, required_for_completion }, index) => (
              <li key={id} className="min-w-0 rounded-lg border border-border-strong p-3">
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
      <fieldset disabled={pending} className="min-w-0" aria-describedby={hasPrerequisiteIssue ? "prerequisite-error" : undefined}>
        <legend id="course-prerequisites" tabIndex={-1} aria-describedby={hasPrerequisiteIssue ? "prerequisite-error" : undefined}
          className="mb-2 text-lg font-semibold">Prerequisites</legend>
        {hasPrerequisiteIssue && <p id="prerequisite-error" className="mb-2 text-sm text-warning">
          {prerequisiteError ?? "Remove unavailable prerequisites before publishing."}
        </p>}
        <EditorChoices label="Courses required before completion" choices={prerequisites} selected={prerequisiteIds}
          empty="No other published courses are available." onChange={onPrerequisiteChange} />
      </fieldset>
      <div className="flex flex-wrap gap-2">
        <SubmitButton id="save-review-draft" name="intent" value="save-course" pendingMessage="Saving draft"
          disabled={pending || !canSave}>Save draft</SubmitButton>
        <SubmitButton id="confirm-course-review" name="intent" value="review-course" pendingMessage="Confirming course review"
          disabled={pending || !canReviewCourse}>Confirm course review</SubmitButton>
        <SubmitButton variant="primary" name="intent" value="publish" pendingMessage="Publishing course"
          disabled={pending || !canPublish}>Publish</SubmitButton>
      </div>
    </form>
  );
}
