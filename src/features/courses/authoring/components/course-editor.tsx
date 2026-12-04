"use client";

import { useActionState, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import { z } from "zod";
import { createAssessmentDraft } from "@/src/features/assessments/actions/create-assessment-draft";
import { deleteAssessmentDraft } from "@/src/features/assessments/actions/delete-assessment-draft";
import { reviewAssessmentDraft } from "@/src/features/assessments/actions/review-assessment-draft";
import { saveAssessmentDraft } from "@/src/features/assessments/actions/save-assessment-draft";
import { publishCourse } from "../actions/publish-course";
import { reviewCourseDraft } from "../actions/review-course-draft";
import { saveCourseDraft } from "../actions/save-course-draft";
import { CourseActionFeedback, CourseFailureReference } from "@/src/features/courses/shared/components/course-action-form";
import { LessonSourceDetails } from "@/src/features/courses/imports/components/lesson-source-details";
import { SourceImport } from "@/src/features/courses/imports/components/source-import";
import { uploadLessonMedia, VideoLessonEditor, type LessonMedia, type PendingLessonMedia } from "./video-lesson-editor";
import { Feedback } from "@/src/components/ui/feedback";
import { Field } from "@/src/components/ui/field";
import type { CourseActionState } from "@/src/features/courses/shared/types/action-state";
import type { readCourseDraft } from "../queries/get-course-draft.server";
import type { DraftLessonInput } from "../schemas/course-draft.schema";
import type { CourseImport, ImportError } from "@/src/infrastructure/processing/import-contract";
import { DeleteDraftDialog } from "./delete-draft-dialog";
import { AssessmentEditor, assessmentPolicyReady, questionLabel, questionMissingFields, savedAssessmentFields, type AssessmentFields } from "@/src/features/assessments/components/assessment-editor";
import { CourseReview, type EditorDestination } from "./course-review";
import { EditorChoices, moveItem } from "./editor-fields";
import { LessonEditor, LessonOutline } from "./lesson-editor";
import { buttonClass } from "@/src/components/ui/button";
import { SubmitButton } from "@/src/components/ui/submit-button";
import { formClasses } from "@/src/components/ui/field";
import { Notice } from "@/src/components/ui/notice";
import { Dialog, DialogActions, dialogClasses } from "@/src/components/ui/dialog";

type Draft = NonNullable<Awaited<ReturnType<typeof readCourseDraft>>>;
type Tab = EditorDestination["tab"];
type CourseEdits = {
  revision: number;
  title?: string;
  summary?: string;
  lessons?: DraftLessonInput[];
  topicIds?: string[];
  specialisationIds?: string[];
  prerequisiteIds?: string[];
};
type AssessmentEdits = { id: string; revision: number; fields: AssessmentFields };
type PendingMedia = Record<string, Partial<Record<LessonMedia, PendingLessonMedia>>>;

const tabs: readonly Tab[] = ["Lessons", "Assessments", "Review"];
const assessmentCreationRequest = z.object({
  versionId: z.uuid(),
  revision: z.number().int().min(1).max(2_147_483_647),
  requestKey: z.uuid(),
});

function versionForm(id: string, revision: number) {
  const form = new FormData();
  form.set("version_id", id);
  form.set("draft_revision", String(revision));
  return form;
}

export function CourseEditor({ draft, initialImport }: { draft: Draft; initialImport: CourseImport | ImportError | null }) {
  const { course, lessons, assessments } = draft;
  const [tab, setTab] = useState<Tab>("Lessons");
  const [destination, setDestination] = useState<EditorDestination | null>(null);
  const [selectedLessonId, setSelectedLessonId] = useState<string>();
  const [selectedAssessmentId, setSelectedAssessmentId] = useState<string>();
  const [selectedQuestionId, setSelectedQuestionId] = useState<string>();
  const [courseEdits, setCourseEdits] = useState<CourseEdits | null>(null);
  const [pendingMedia, setPendingMedia] = useState<PendingMedia>({});
  const [assessmentEdits, setAssessmentEdits] = useState<AssessmentEdits | null>(null);
  const [assessmentDeletion, setAssessmentDeletion] = useState("");
  const [publicationPrerequisiteError, setPublicationPrerequisiteError] = useState<string>();
  const [resolvedSourceConflict, setResolvedSourceConflict] = useState<string>();
  const tabButtons = useRef<Partial<Record<Tab, HTMLButtonElement>>>({});
  const dialog = useRef<HTMLDialogElement>(null);
  const stayHere = useRef<HTMLButtonElement>(null);
  const focusAfterSwitch = useRef<string>(undefined);
  const dialogOpener = useRef<HTMLElement>(null);
  const pendingAssessmentCreation = useRef<z.infer<typeof assessmentCreationRequest>>(undefined);

  const editedLessons: readonly DraftLessonInput[] = courseEdits?.lessons ?? lessons;
  const lesson = editedLessons.find(({ id }) => id === selectedLessonId) ?? editedLessons[0];
  const savedLesson = lessons.find(({ id }) => id === lesson?.id);
  const lessonSources = savedLesson && draft.lessonSources[savedLesson.id];
  const pendingSource = savedLesson ? undefined : lesson?.source_ref;
  const assessment = assessmentEdits
    ? assessments.find(({ id }) => id === assessmentEdits.id)
    : assessments.find(({ id }) => id === selectedAssessmentId) ?? assessments.at(-1);
  const assessmentFields = assessmentEdits?.fields ?? (assessment && savedAssessmentFields(assessment));
  const dirty = Boolean(courseEdits || assessmentEdits);
  const title = courseEdits?.title ?? course.title ?? "";
  const summary = courseEdits?.summary ?? course.summary ?? "";
  const blockers = assessments.flatMap(({ id: assessmentId, title: assessmentTitle, questions }) => questions.flatMap(
    (question, index) => question.lesson_ids.map((lessonId) => ({
      lessonId, assessmentId, questionId: question.id,
      label: `${assessmentTitle || "Untitled assessment"} · ${questionLabel(question, index)}`,
    })),
  ));

  function changeCourse(changes: Omit<Partial<CourseEdits>, "revision">) {
    setCourseEdits((edits) => ({ revision: course.draft_revision, ...edits, ...changes }));
  }

  function changeAssessment(changes: Partial<AssessmentFields>) {
    if (!assessment || !assessmentFields) return;
    setSelectedAssessmentId(assessment.id);
    setAssessmentEdits((edits) => ({
      id: edits?.id ?? assessment.id,
      revision: edits?.revision ?? assessment.draft_revision,
      fields: { ...(edits?.fields ?? assessmentFields), ...changes },
    }));
  }

  function editLesson(change: Partial<Pick<DraftLessonInput, "title" | "body_markdown" | "transcript_markdown" | "source_ref">>): string {
    if (!lesson) {
      const added: DraftLessonInput = {
        id: crypto.randomUUID(), title: "", body_markdown: course.format === "video" ? null : "",
        required_for_completion: null, ...change,
      };
      changeCourse({ lessons: [added] });
      setSelectedLessonId(added.id);
      return added.id;
    }
    changeCourse({ lessons: editedLessons.map((item) => item.id === lesson.id ? { ...item, ...change } : item) });
    return lesson.id;
  }

  function updateMedia(lessonId: string, kind: LessonMedia, file: PendingLessonMedia) {
    setPendingMedia((previous) => ({ ...previous, [lessonId]: { ...previous[lessonId], [kind]: file } }));
  }

  async function attachSelectedMedia(lessonsToSave: DraftLessonInput[]) {
    const prepared: DraftLessonInput[] = [];
    for (const item of lessonsToSave) {
      const updated = { ...item };
      for (const kind of ["video", "caption"] as const) {
        const selected = pendingMedia[item.id]?.[kind];
        if (!selected) continue;
        let mediaId = selected.uploadedId;
        if (!mediaId) {
          const upload = await uploadLessonMedia(course.id, kind, selected.file);
          if ("error" in upload) {
            updateMedia(item.id, kind, { file: selected.file, error: upload.error });
            if (tab === "Lessons") {
              setSelectedLessonId(item.id);
              focusAfterSwitch.current = `lesson-${kind}`;
            }
            return null;
          }
          mediaId = upload.id;
          updateMedia(item.id, kind, { file: selected.file, uploadedId: mediaId });
        }
        if (kind === "video") updated.video_file_id = mediaId;
        else updated.caption_file_id = mediaId;
      }
      prepared.push(updated);
    }
    return prepared;
  }

  function selectLesson(id: string) {
    setSelectedLessonId(id);
    document.getElementById("lesson-title")?.focus();
  }

  function addLesson(source?: Pick<DraftLessonInput, "body_markdown" | "source_ref">) {
    const added: DraftLessonInput = {
      id: crypto.randomUUID(), title: "", body_markdown: course.format === "video" ? null : "",
      required_for_completion: null, ...source,
    };
    changeCourse({ lessons: [...editedLessons, added] });
    selectLesson(added.id);
  }

  function setTabDestination(target: EditorDestination) {
    if (target.assessmentId) {
      setSelectedAssessmentId(target.assessmentId);
      setSelectedQuestionId(target.questionId);
    }
    if (target.lessonId) setSelectedLessonId(target.lessonId);
    if (target.focusId && target.tab === tab && (!target.assessmentId || target.assessmentId === assessment?.id)) {
      document.getElementById(target.focusId)?.focus();
    } else {
      focusAfterSwitch.current = target.focusId ?? `editor-tab-${target.tab}`;
    }
    setTab(target.tab);
  }

  function requestDestination(target: EditorDestination, opener?: HTMLElement) {
    if (pending || (target.tab === tab && !target.assessmentId && !target.focusId)) return;
    if (!dirty || (target.tab === tab && (!target.assessmentId || target.assessmentId === assessment?.id))) {
      setTabDestination(target);
      return;
    }
    dialogOpener.current = opener ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    flushSync(() => setDestination(target));
    dialog.current?.showModal();
    stayHere.current?.focus();
  }

  function handleTabKey(event: KeyboardEvent<HTMLButtonElement>, current: Tab) {
    const index = tabs.indexOf(current);
    const directions: Partial<Record<string, Tab>> = {
      Home: "Lessons",
      End: "Review",
      ArrowLeft: tabs[(index + tabs.length - 1) % tabs.length],
      ArrowRight: tabs[(index + 1) % tabs.length],
    };
    const target = directions[event.key];
    if (!target) return;
    event.preventDefault();
    tabButtons.current[target]?.focus();
  }

  async function saveCourse(previous: CourseActionState): Promise<CourseActionState> {
    if (!courseEdits) return previous;
    const form = versionForm(course.id, courseEdits.revision);
    if (courseEdits.title !== undefined) form.set("title", courseEdits.title);
    if (courseEdits.summary !== undefined) form.set("summary", courseEdits.summary);
    if (courseEdits.lessons) {
      const prepared = course.format === "video" ? await attachSelectedMedia(courseEdits.lessons) : courseEdits.lessons;
      if (!prepared) return { status: "idle" };
      form.set("lessons", JSON.stringify(prepared));
      const complete = prepared.length > 0 && prepared.every((item) => item.required_for_completion !== null);
      form.set("lesson_confirmation", complete ? "student" : "");
    }
    if (courseEdits.prerequisiteIds) form.set("prerequisite_course_ids", JSON.stringify(courseEdits.prerequisiteIds));
    if (courseEdits.topicIds) form.set("topic_ids", JSON.stringify(courseEdits.topicIds));
    if (courseEdits.specialisationIds) form.set("specialisation_ids", JSON.stringify(courseEdits.specialisationIds));
    const result = await saveCourseDraft(previous, form);
    if (result.status === "success") {
      if (courseEdits.prerequisiteIds) setPublicationPrerequisiteError(undefined);
      setCourseEdits(null);
      setPendingMedia({});
    } else if (result.status === "error" && result.code === "STALE_REVISION" && result.field_errors?.source_ref) {
      if (!pendingSource) setSelectedLessonId(courseEdits.lessons?.find(({ source_ref }) => source_ref)?.id);
      setTab("Lessons");
    }
    return result;
  }

  async function saveAssessment(previous: CourseActionState) {
    if (!assessmentEdits) return previous;
    const form = versionForm(assessmentEdits.id, assessmentEdits.revision);
    form.set("course_version_id", course.id);
    const { questions, ...fields } = assessmentEdits.fields;
    for (const [name, value] of Object.entries(fields)) form.set(name, value);
    form.set("questions", JSON.stringify(questions));
    const result = await saveAssessmentDraft(previous, form);
    if (result.status === "success") setAssessmentEdits(null);
    return result;
  }

  async function addAssessment(previous: CourseActionState): Promise<CourseActionState> {
    const storageKey = `ecskwela:assessment-creation:${course.id}`;
    const cached = pendingAssessmentCreation.current;
    let request = cached?.versionId === course.id ? cached : undefined;
    if (!request) {
      try {
        const saved = assessmentCreationRequest.safeParse(JSON.parse(sessionStorage.getItem(storageKey) ?? "null"));
        if (saved.success && saved.data.versionId === course.id) request = saved.data;
      } catch {
        // Keep the mounted editor usable when browser storage is unavailable.
      }
      request ??= { versionId: course.id, revision: course.draft_revision, requestKey: crypto.randomUUID() };
      pendingAssessmentCreation.current = request;
      try {
        sessionStorage.setItem(storageKey, JSON.stringify(request));
      } catch {
        // The in-memory request is still available for retries in this editor.
      }
    }
    const form = versionForm(request.versionId, request.revision);
    form.set("request_key", request.requestKey);

    let result: Awaited<ReturnType<typeof createAssessmentDraft>>;
    try {
      result = await createAssessmentDraft(previous, form);
    } catch {
      return {
        status: "error", code: "UNAVAILABLE", request_id: request.requestKey,
        message: "Assessment creation could not be confirmed. Try again to recover the draft.",
      };
    }
    if (result.status === "success" || result.code === "STALE_REVISION") {
      pendingAssessmentCreation.current = undefined;
      try {
        sessionStorage.removeItem(storageKey);
      } catch {
        // A confirmed response can be shown even when browser storage is unavailable.
      }
    }
    if (result.status === "success") {
      setSelectedAssessmentId(result.assessment_id);
      setSelectedQuestionId(undefined);
      focusAfterSwitch.current = "assessment-title";
    }
    return result;
  }

  const [state, act, pending] = useActionState(async (previous: CourseActionState, form: FormData) => {
    setAssessmentDeletion("");
    const courseForm = versionForm(course.id, course.draft_revision);
    switch (form.get("intent")) {
      case "save-course":
        return saveCourse(previous);
      case "save-assessment":
        return saveAssessment(previous);
      case "save-and-switch": {
        const result = await (assessmentEdits ? saveAssessment(previous) : saveCourse(previous));
        dialogOpener.current = null;
        dialog.current?.close();
        if (result.status === "success" && destination) setTabDestination(destination);
        return result;
      }
      case "create-assessment":
        return addAssessment(previous);
      case "review-assessment": {
        if (!assessment) return previous;
        const assessmentForm = versionForm(assessment.id, assessment.draft_revision);
        assessmentForm.set("course_version_id", course.id);
        return reviewAssessmentDraft(previous, assessmentForm);
      }
      case "review-course":
        return reviewCourseDraft(previous, courseForm);
      case "publish": {
        courseForm.set("assessment_revisions", JSON.stringify(
          Object.fromEntries(assessments.map((version) => [version.id, version.draft_revision])),
        ));
        const result = await publishCourse(previous, courseForm);
        if (result.status === "error") {
          setPublicationPrerequisiteError(result.field_errors?.prerequisite_course_ids);
        }
        return result;
      }
      default:
        return previous;
    }
  }, { status: "idle" });

  useEffect(() => {
    if (pending || !focusAfterSwitch.current) return;
    const target = document.getElementById(focusAfterSwitch.current);
    if (!target || target.matches(":disabled")) return;
    target.focus();
    focusAfterSwitch.current = undefined;
  }, [pending, tab, dirty, selectedLessonId, selectedAssessmentId, selectedQuestionId, assessment?.id, assessmentDeletion]);

  const assessmentReviewed = assessment?.reviewed_revision != null && assessment.reviewed_revision === assessment.draft_revision;
  const assessmentComplete = assessmentFields && assessmentFields.title.trim() &&
    assessmentFields.questions.length > 0 && assessmentFields.questions.every((question) => !questionMissingFields(question).length) &&
    assessmentPolicyReady(assessmentFields);
  const prerequisites = draft.prerequisiteChoices.map(({ id, title }) => ({ id, name: title }));
  const unavailablePrerequisites = draft.prerequisiteIds.filter((id) => !prerequisites.some((choice) => choice.id === id));
  const errors = state.status === "error" ? state.field_errors : undefined;
  const sourceConflictId = state.status === "error" && state.code === "STALE_REVISION" && errors?.source_ref
    ? state.request_id : undefined;
  const hasSourceConflict = Boolean(sourceConflictId && sourceConflictId !== resolvedSourceConflict
    && editedLessons.some(({ source_ref }) => source_ref));
  const prerequisiteError = publicationPrerequisiteError ??
    (courseEdits?.prerequisiteIds ? errors?.prerequisite_course_ids : undefined);
  const assessmentTitle = assessment?.title?.trim() || "Untitled assessment";

  return (
    <div className="min-w-0 rounded-2xl border border-border-strong bg-card">
      <div role="tablist" aria-label="Course editor" className="flex border-b border-border-strong px-2 sm:px-4">
        {tabs.map((item) => (
          <button key={item} id={`editor-tab-${item}`}
            ref={(element) => { if (element) tabButtons.current[item] = element; }}
            type="button" role="tab" aria-selected={item === tab} aria-controls={`editor-panel-${item}`}
            tabIndex={item === tab ? 0 : -1} onClick={(event) => requestDestination({ tab: item }, event.currentTarget)}
            onKeyDown={(event) => handleTabKey(event, item)}
            className="min-h-11 border-b-2 border-transparent px-2.5 text-sm font-semibold aria-selected:border-primary aria-selected:text-primary sm:px-4">
            {item}
          </button>
        ))}
      </div>
      <div className="p-4 sm:p-6">
        {!pending && (assessmentDeletion
          ? <Notice tone="success" role="status">{assessmentDeletion}</Notice>
          : sourceConflictId ? hasSourceConflict && (
            <div className="phase-one-error-summary" key={sourceConflictId}>
              <Feedback id="lesson-source-conflict" kind="error" focus>
                {errors?.source_ref}
              </Feedback>
              <CourseFailureReference reference={sourceConflictId} />
            </div>
          ) : <CourseActionFeedback state={state} />)}
        <div role="tabpanel" id="editor-panel-Lessons" aria-labelledby="editor-tab-Lessons" hidden={tab !== "Lessons"}>
          {tab === "Lessons" && <form action={act} className={formClasses.form}>
            <fieldset disabled={pending} className="grid min-w-0 gap-4">
              <div className="grid min-w-0 gap-4 sm:grid-cols-2">
                <Field id="course-title" label="Course title" value={title} onChange={(event) => changeCourse({ title: event.target.value })} />
                <Field id="course-summary" label="Course summary" value={summary} onChange={(event) => changeCourse({ summary: event.target.value })} />
              </div>
              <LessonOutline lessons={editedLessons} selectedId={lesson?.id} onSelect={selectLesson}
                onAdd={() => addLesson()}
                onMove={(index, offset) => {
                  const id = editedLessons[index].id;
                  flushSync(() => changeCourse({ lessons: moveItem(editedLessons, index, offset) }));
                  document.getElementById(`lesson-outline-${id}`)?.focus();
                }}
                onRemove={(index) => {
                  const removed = editedLessons[index];
                  const remaining = editedLessons.filter((_, itemIndex) => itemIndex !== index);
                  changeCourse({ lessons: remaining });
                  if (pendingMedia[removed.id]) {
                    const files = { ...pendingMedia };
                    delete files[removed.id];
                    setPendingMedia(files);
                  }
                  if (removed.id === lesson?.id) {
                    setSelectedLessonId(remaining[Math.max(0, index - 1)]?.id);
                  }
                  document.getElementById("lesson-title")?.focus();
                }}
                blockers={blockers} onOpenQuestion={(assessmentId, questionId) =>
                  requestDestination({ tab: "Assessments", assessmentId, questionId, focusId: "question-editor-heading" })} />
              {course.format === "video" ? (
                <VideoLessonEditor title={lesson?.title ?? ""} transcript={lesson?.transcript_markdown ?? ""}
                  savedLesson={savedLesson} files={lesson && pendingMedia[lesson.id]} saving={pending}
                  onTitleChange={(value) => editLesson({ title: value })}
                  onTranscriptChange={(value) => editLesson({ transcript_markdown: value })}
                  onSelect={(kind, file) => updateMedia(editLesson({}), kind, { file })} />
              ) : (
                <LessonEditor title={lesson?.title ?? ""} source={lesson?.body_markdown ?? ""}
                  onTitleChange={(value) => editLesson({ title: value })}
                  onSourceChange={(value) => editLesson({ body_markdown: value })} />
              )}
              {lessonSources && lessonSources.length > 0 &&
                <LessonSourceDetails key={savedLesson?.id} sources={lessonSources} />}
              {pendingSource && <div className="flex flex-wrap items-center gap-x-3">
                <p className="text-sm text-muted-foreground">Source selected for this unsaved lesson.</p>
                <button type="button" className={buttonClass} data-variant="secondary"
                  aria-describedby={!pending && hasSourceConflict ? "lesson-source-conflict" : undefined}
                  onClick={() => {
                    editLesson({ source_ref: undefined });
                    setResolvedSourceConflict(sourceConflictId);
                    document.getElementById("lesson-title")?.focus();
                  }}>Remove source</button>
              </div>}
              {draft.topicChoices.length > 0 && <EditorChoices label="Course topics" choices={draft.topicChoices}
                selected={courseEdits?.topicIds ?? draft.topicIds} empty={null} onChange={(topicIds) => changeCourse({ topicIds })} />}
              {draft.specialisationChoices.length > 0 && <EditorChoices label="Specialisations" choices={draft.specialisationChoices}
                selected={courseEdits?.specialisationIds ?? draft.specialisationIds} empty={null}
                onChange={(specialisationIds) => changeCourse({ specialisationIds })} />}
            </fieldset>
            <div>
              <SubmitButton variant="primary" name="intent" value="save-course" disabled={pending || !courseEdits}
                pendingMessage="Saving draft">Save draft</SubmitButton>
            </div>
          </form>}
          {course.format === "text" && <SourceImport key={course.id} draftId={course.id}
            draftRevision={course.draft_revision} initialImport={initialImport} isVisible={tab === "Lessons"}
            sourceConflictId={sourceConflictId} sourceToUpdate={hasSourceConflict ? pendingSource : undefined}
            isSavingDraft={pending} onUseSource={(text, segmentId, reviewRevision) => {
              if (pending) return;
              const source_ref = { segment_id: segmentId, review_revision: reviewRevision };
              if (hasSourceConflict && pendingSource?.segment_id === segmentId && pendingSource.review_revision !== reviewRevision) {
                editLesson({ source_ref });
                setResolvedSourceConflict(sourceConflictId);
                document.getElementById("lesson-title")?.focus();
              } else {
                addLesson({ body_markdown: text, source_ref });
              }
            }} />}
        </div>
        <div role="tabpanel" id="editor-panel-Assessments" aria-labelledby="editor-tab-Assessments" hidden={tab !== "Assessments"}>
          {tab === "Assessments" && <>
            <form action={act} className={formClasses.form}>
              <div className="flex flex-wrap items-end justify-between gap-3">
                {assessments.length > 1 && assessment && (
                  <div className={`${formClasses.field} min-w-0`}>
                    <label htmlFor="selected-assessment">Assessment to edit</label>
                    <select id="selected-assessment" value={assessment.id} disabled={pending}
                      className="min-h-11 w-full min-w-0 rounded-lg border border-input bg-card px-3 py-2"
                      onChange={(event) => requestDestination(
                        { tab: "Assessments", assessmentId: event.target.value, focusId: "assessment-title" }, event.currentTarget,
                      )}>
                      {assessments.map(({ id, title }, index) => <option key={id} value={id}>{title || `Untitled assessment ${index + 1}`}</option>)}
                    </select>
                  </div>
                )}
                <SubmitButton id="add-assessment" variant={assessment ? "secondary" : "primary"}
                  name="intent" value="create-assessment" disabled={pending || dirty}
                  pendingMessage="Adding assessment">Add assessment</SubmitButton>
              </div>
              {assessmentFields && (
                <>
                  <fieldset disabled={pending} className="grid min-w-0 gap-4">
                    <AssessmentEditor fields={assessmentFields} selectedQuestionId={selectedQuestionId}
                      onSelect={(id) => {
                        setSelectedQuestionId(id);
                        if (id === selectedQuestionId) document.getElementById("question-editor-heading")?.focus();
                        else focusAfterSwitch.current = "question-editor-heading";
                      }}
                      onChange={changeAssessment} topicalChoices={draft.topicChoices}
                      lessonChoices={lessons.map(({ id, title }, index) => ({ id, name: title || `Untitled lesson ${index + 1}` }))}
                      errors={errors} />
                  </fieldset>
                  <div className="flex flex-wrap gap-2">
                    <SubmitButton variant="primary" name="intent" value="save-assessment" disabled={pending || !assessmentEdits}
                      pendingMessage="Saving assessment">Save assessment</SubmitButton>
                    <SubmitButton id="confirm-assessment-review" name="intent" value="review-assessment" pendingMessage="Confirming assessment review"
                      disabled={pending || dirty || assessmentReviewed || !assessmentComplete}>Confirm assessment review</SubmitButton>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {assessmentReviewed && !dirty ? "Reviewed at the current revision." : "Save the questions and each policy before confirming review."}
                  </p>
                </>
              )}
            </form>
            {assessment && <div className="mt-4">
              <DeleteDraftDialog action={deleteAssessmentDraft}
                fields={{
                  version_id: assessment.id, course_version_id: course.id,
                  draft_revision: assessmentEdits?.revision ?? assessment.draft_revision,
                }}
                heading={`Delete assessment draft “${assessmentTitle}”?`}
                warning={assessmentEdits
                  ? "This permanently removes the assessment draft, its unpublished questions and your unsaved changes."
                  : "This permanently removes the assessment draft and its unpublished questions."}
                actionLabel="Delete assessment draft" pendingMessage="Deleting assessment draft" disabled={pending}
                onDeleted={(message) => {
                  focusAfterSwitch.current = "add-assessment";
                  setAssessmentEdits(null);
                  setSelectedAssessmentId(undefined);
                  setSelectedQuestionId(undefined);
                  setAssessmentDeletion(message);
                }} />
            </div>}
          </>}
        </div>
        <div role="tabpanel" id="editor-panel-Review" aria-labelledby="editor-tab-Review" hidden={tab !== "Review"}>
          {tab === "Review" && <CourseReview draft={draft} editedLessons={editedLessons}
            prerequisites={[...prerequisites, ...unavailablePrerequisites.map((id) => ({ id, name: "Unavailable prerequisite" }))]}
            prerequisiteIds={courseEdits?.prerequisiteIds ?? draft.prerequisiteIds}
            hasUnavailablePrerequisites={unavailablePrerequisites.length > 0}
            prerequisiteError={prerequisiteError}
            onPrerequisiteChange={(prerequisiteIds) => changeCourse({ prerequisiteIds })}
            onLessonRequirementChange={(id, value) => changeCourse({
              lessons: editedLessons.map((item) => item.id === id ? { ...item, required_for_completion: value } : item),
            })}
            onResolve={requestDestination} act={act} pending={pending} dirty={dirty} canSave={Boolean(courseEdits)} />}
        </div>
      </div>
      <Dialog ref={dialog} aria-labelledby="switch-tab-heading" aria-describedby="switch-tab-help"
        onCancel={(event) => { if (pending) event.preventDefault(); }}
        onClose={() => dialogOpener.current?.focus()}>
        <form action={act} className="grid gap-4">
          <h2 id="switch-tab-heading">Unsaved changes</h2>
          <p id="switch-tab-help" className={dialogClasses.context}>Save your changes before switching to {destination?.assessmentId && destination.tab === tab
            ? "another assessment" : destination?.tab}?</p>
          <DialogActions>
            <SubmitButton variant="primary" name="intent" value="save-and-switch" disabled={pending}
              pendingMessage="Saving changes before switching">Save and switch</SubmitButton>
            <button className={buttonClass} data-variant="secondary" type="button" disabled={pending} onClick={() => {
              setCourseEdits(null);
              setPendingMedia({});
              setAssessmentEdits(null);
              dialogOpener.current = null;
              dialog.current?.close();
              if (destination) setTabDestination(destination);
            }}>Discard and switch</button>
            <button ref={stayHere} className={buttonClass} data-variant="secondary" type="button" disabled={pending}
              onClick={() => dialog.current?.close()}>Stay here</button>
          </DialogActions>
        </form>
      </Dialog>
    </div>
  );
}
