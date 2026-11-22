"use client";

import { useActionState, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import {
  createAssessmentDraft, deleteAssessmentDraft, publishCourse, reviewAssessmentDraft, reviewCourseDraft, saveAssessmentDraft, saveCourseDraft,
} from "@/src/app/actions/course-authoring";
import { CourseActionFeedback } from "@/src/components/courses/course-action-form";
import { Field } from "@/src/components/ui/field";
import type { CourseActionState } from "@/src/lib/courses/action-state";
import type { readCourseDraft } from "@/src/lib/courses/authoring";
import type { DraftLessonInput } from "@/src/lib/courses/draft-changes";
import { DeleteDraftDialog } from "../../delete-draft-dialog";
import { AssessmentEditor, assessmentPolicyReady, questionLabel, questionMissingFields, savedAssessmentFields, type AssessmentFields } from "./assessment-editor";
import { CourseReview, type EditorDestination } from "./course-review";
import { EditorChoices, moveItem } from "./editor-fields";
import { LessonEditor, LessonOutline } from "./lesson-editor";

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

const tabs: readonly Tab[] = ["Lessons", "Assessments", "Review"];

function versionForm(id: string, revision: number) {
  const form = new FormData();
  form.set("version_id", id);
  form.set("draft_revision", String(revision));
  return form;
}

export function CourseEditor({ draft }: { draft: Draft }) {
  const { course, lessons, assessments } = draft;
  const [tab, setTab] = useState<Tab>("Lessons");
  const [destination, setDestination] = useState<EditorDestination | null>(null);
  const [selectedLessonId, setSelectedLessonId] = useState<string>();
  const [selectedAssessmentId, setSelectedAssessmentId] = useState<string>();
  const [selectedQuestionId, setSelectedQuestionId] = useState<string>();
  const [courseEdits, setCourseEdits] = useState<CourseEdits | null>(null);
  const [assessmentEdits, setAssessmentEdits] = useState<AssessmentEdits | null>(null);
  const [assessmentDeletion, setAssessmentDeletion] = useState("");
  const [publicationPrerequisiteError, setPublicationPrerequisiteError] = useState<string>();
  const tabButtons = useRef<Partial<Record<Tab, HTMLButtonElement>>>({});
  const dialog = useRef<HTMLDialogElement>(null);
  const stayHere = useRef<HTMLButtonElement>(null);
  const focusAfterSwitch = useRef<string>(undefined);
  const dialogOpener = useRef<HTMLElement>(null);

  const editedLessons = courseEdits?.lessons ?? lessons;
  const lesson = editedLessons.find(({ id }) => id === selectedLessonId) ?? editedLessons[0];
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

  function editLesson(change: Partial<Pick<DraftLessonInput, "title" | "body_markdown">>) {
    if (!lesson) {
      const added: DraftLessonInput = {
        id: crypto.randomUUID(), title: "", body_markdown: "", required_for_completion: null, ...change,
      };
      changeCourse({ lessons: [added] });
      setSelectedLessonId(added.id);
      return;
    }
    changeCourse({ lessons: editedLessons.map((item) => item.id === lesson.id ? { ...item, ...change } : item) });
  }

  function selectLesson(id: string) {
    setSelectedLessonId(id);
    document.getElementById("lesson-title")?.focus();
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

  async function saveCourse(previous: CourseActionState) {
    if (!courseEdits) return previous;
    const form = versionForm(course.id, courseEdits.revision);
    if (courseEdits.title !== undefined) form.set("title", courseEdits.title);
    if (courseEdits.summary !== undefined) form.set("summary", courseEdits.summary);
    if (courseEdits.lessons) {
      form.set("lessons", JSON.stringify(courseEdits.lessons));
      const complete = courseEdits.lessons.length > 0 &&
        courseEdits.lessons.every((item) => item.required_for_completion !== null);
      form.set("lesson_confirmation", complete ? "student" : "");
    }
    if (courseEdits.prerequisiteIds) form.set("prerequisite_course_ids", JSON.stringify(courseEdits.prerequisiteIds));
    if (courseEdits.topicIds) form.set("topic_ids", JSON.stringify(courseEdits.topicIds));
    if (courseEdits.specialisationIds) form.set("specialisation_ids", JSON.stringify(courseEdits.specialisationIds));
    const result = await saveCourseDraft(previous, form);
    if (result.status === "success") {
      if (courseEdits.prerequisiteIds) setPublicationPrerequisiteError(undefined);
      setCourseEdits(null);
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
      case "create-assessment": {
        const result = await createAssessmentDraft(previous, courseForm);
        if (result.status === "success") {
          setSelectedAssessmentId(undefined);
          setSelectedQuestionId(undefined);
          focusAfterSwitch.current = "assessment-title";
        }
        return result;
      }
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
  }, [pending, tab, dirty, selectedAssessmentId, selectedQuestionId, assessment?.id, assessmentDeletion]);

  const assessmentReviewed = assessment?.reviewed_revision != null && assessment.reviewed_revision === assessment.draft_revision;
  const assessmentComplete = assessmentFields && assessmentFields.title.trim() &&
    assessmentFields.questions.length > 0 && assessmentFields.questions.every((question) => !questionMissingFields(question).length) &&
    assessmentPolicyReady(assessmentFields);
  const prerequisites = draft.prerequisiteChoices.map(({ id, title }) => ({ id, name: title }));
  const unavailablePrerequisites = draft.prerequisiteIds.filter((id) => !prerequisites.some((choice) => choice.id === id));
  const errors = state.status === "error" ? state.field_errors : undefined;
  const prerequisiteError = publicationPrerequisiteError ??
    (courseEdits?.prerequisiteIds ? errors?.prerequisite_course_ids : undefined);
  const assessmentTitle = assessment?.title?.trim() || "Untitled assessment";

  return (
    <div className="min-w-0 rounded-2xl border border-slate-300 bg-white">
      <div role="tablist" aria-label="Course editor" className="flex border-b border-slate-300 px-2 sm:px-4">
        {tabs.map((item) => (
          <button key={item} id={`editor-tab-${item}`}
            ref={(element) => { if (element) tabButtons.current[item] = element; }}
            type="button" role="tab" aria-selected={item === tab} aria-controls={`editor-panel-${item}`}
            tabIndex={item === tab ? 0 : -1} onClick={(event) => requestDestination({ tab: item }, event.currentTarget)}
            onKeyDown={(event) => handleTabKey(event, item)}
            className="min-h-11 border-b-2 border-transparent px-2.5 text-sm font-semibold aria-selected:border-blue-700 aria-selected:text-blue-800 sm:px-4">
            {item}
          </button>
        ))}
      </div>
      <div className="p-4 sm:p-6">
        {pending ? <p className="phase-one-notice" role="status">Saving changes…</p> : assessmentDeletion
          ? <p className="phase-one-notice" data-tone="success" role="status">{assessmentDeletion}</p>
          : <CourseActionFeedback state={state} />}
        <div role="tabpanel" id="editor-panel-Lessons" aria-labelledby="editor-tab-Lessons" hidden={tab !== "Lessons"}>
          {tab === "Lessons" && <form action={act} className="phase-one-form" aria-busy={pending}>
            <fieldset disabled={pending} className="grid min-w-0 gap-4">
              <div className="grid min-w-0 gap-4 sm:grid-cols-2">
                <Field id="course-title" label="Course title" value={title} onChange={(event) => changeCourse({ title: event.target.value })} />
                <Field id="course-summary" label="Course summary" value={summary} onChange={(event) => changeCourse({ summary: event.target.value })} />
              </div>
              <LessonOutline lessons={editedLessons} selectedId={lesson?.id} onSelect={selectLesson}
                onAdd={() => {
                  const added: DraftLessonInput = {
                    id: crypto.randomUUID(), title: "", body_markdown: "", required_for_completion: null,
                  };
                  changeCourse({ lessons: [...editedLessons, added] });
                  selectLesson(added.id);
                }}
                onMove={(index, offset) => {
                  const id = editedLessons[index].id;
                  flushSync(() => changeCourse({ lessons: moveItem(editedLessons, index, offset) }));
                  document.getElementById(`lesson-outline-${id}`)?.focus();
                }}
                onRemove={(index) => {
                  const remaining = editedLessons.filter((_, itemIndex) => itemIndex !== index);
                  changeCourse({ lessons: remaining });
                  if (editedLessons[index]?.id === lesson?.id) {
                    setSelectedLessonId(remaining[Math.max(0, index - 1)]?.id);
                  }
                  document.getElementById("lesson-title")?.focus();
                }}
                blockers={blockers} onOpenQuestion={(assessmentId, questionId) =>
                  requestDestination({ tab: "Assessments", assessmentId, questionId, focusId: "question-editor-heading" })} />
              <LessonEditor title={lesson?.title ?? ""} source={lesson?.body_markdown ?? ""}
                onTitleChange={(value) => editLesson({ title: value })}
                onSourceChange={(value) => editLesson({ body_markdown: value })} />
              {draft.topicChoices.length > 0 && <EditorChoices label="Course topics" choices={draft.topicChoices}
                selected={courseEdits?.topicIds ?? draft.topicIds} empty={null} onChange={(topicIds) => changeCourse({ topicIds })} />}
              {draft.specialisationChoices.length > 0 && <EditorChoices label="Specialisations" choices={draft.specialisationChoices}
                selected={courseEdits?.specialisationIds ?? draft.specialisationIds} empty={null}
                onChange={(specialisationIds) => changeCourse({ specialisationIds })} />}
            </fieldset>
            <div>
              <button data-phase-one-action="primary" name="intent" value="save-course" disabled={pending || !courseEdits}>Save draft</button>
            </div>
          </form>}
        </div>
        <div role="tabpanel" id="editor-panel-Assessments" aria-labelledby="editor-tab-Assessments" hidden={tab !== "Assessments"}>
          {tab === "Assessments" && <>
            <form action={act} className="phase-one-form" aria-busy={pending}>
              <div className="flex flex-wrap items-end justify-between gap-3">
                {assessments.length > 1 && assessment && (
                  <div className="account-field min-w-0">
                    <label htmlFor="selected-assessment">Assessment to edit</label>
                    <select id="selected-assessment" value={assessment.id} disabled={pending}
                      className="min-h-11 w-full min-w-0 rounded-lg border border-slate-500 bg-white px-3 py-2"
                      onChange={(event) => requestDestination(
                        { tab: "Assessments", assessmentId: event.target.value, focusId: "assessment-title" }, event.currentTarget,
                      )}>
                      {assessments.map(({ id, title }, index) => <option key={id} value={id}>{title || `Untitled assessment ${index + 1}`}</option>)}
                    </select>
                  </div>
                )}
                <button id="add-assessment" data-phase-one-action={assessment ? "secondary" : "primary"}
                  name="intent" value="create-assessment" disabled={pending || dirty}>Add assessment</button>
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
                    <button data-phase-one-action="primary" name="intent" value="save-assessment" disabled={pending || !assessmentEdits}>Save assessment</button>
                    <button id="confirm-assessment-review" data-phase-one-action="secondary" name="intent" value="review-assessment"
                      disabled={pending || dirty || assessmentReviewed || !assessmentComplete}>Confirm assessment review</button>
                  </div>
                  <p className="text-sm text-slate-600">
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
                actionLabel="Delete assessment draft" pendingLabel="Deleting assessment draft…" disabled={pending}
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
      <dialog ref={dialog} aria-labelledby="switch-tab-heading" aria-describedby="switch-tab-help"
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-slate-300 bg-white p-5 backdrop:bg-slate-900/45"
        onCancel={(event) => { if (pending) event.preventDefault(); }}
        onClose={() => dialogOpener.current?.focus()}>
        <form action={act} className="grid gap-4" aria-busy={pending}>
          <h2 id="switch-tab-heading" className="text-xl font-semibold">Unsaved changes</h2>
          <p id="switch-tab-help">Save your changes before switching to {destination?.assessmentId && destination.tab === tab
            ? "another assessment" : destination?.tab}?</p>
          {pending && <p role="status">Saving changes…</p>}
          <div className="flex flex-wrap gap-2">
            <button data-phase-one-action="primary" name="intent" value="save-and-switch" disabled={pending}>Save and switch</button>
            <button data-phase-one-action="secondary" type="button" disabled={pending} onClick={() => {
              setCourseEdits(null);
              setAssessmentEdits(null);
              dialogOpener.current = null;
              dialog.current?.close();
              if (destination) setTabDestination(destination);
            }}>Discard and switch</button>
            <button ref={stayHere} data-phase-one-action="secondary" type="button" disabled={pending}
              onClick={() => dialog.current?.close()}>Stay here</button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
