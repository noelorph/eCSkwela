"use client";

import { useActionState, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, useTransition, type KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import { useRouter } from "next/navigation";
import { reviewAssessmentDraft } from "@/src/features/assessments/actions/review-assessment-draft";
import { AssessmentEditor, assessmentPolicyReady, questionLabel, questionMissingFields, savedAssessmentFields, type AssessmentFields } from "@/src/features/assessments/components/assessment-editor";
import { PATHS } from "@/src/config/paths";
import { Button, buttonClass } from "@/src/components/ui/button";
import { Dialog, DialogActions, dialogClasses } from "@/src/components/ui/dialog";
import { Feedback } from "@/src/components/ui/feedback";
import { formClasses } from "@/src/components/ui/field";
import { Link } from "@/src/components/ui/navigation-link";
import { PageFallback } from "@/src/components/ui/page-fallback";
import { SubmitButton } from "@/src/components/ui/submit-button";
import { StatusChip } from "@/src/components/ui/status-chip";
import { useToast } from "@/src/components/ui/toast";
import text from "@/src/components/ui/text.module.css";
import { CourseFailureReference } from "@/src/features/courses/shared/components/course-action-form";
import { LessonSourceDetails } from "@/src/features/courses/imports/components/lesson-source-details";
import { SourceImport } from "@/src/features/courses/imports/components/source-import";
import type { GenerationConfirmation } from "@/src/features/courses/imports/components/import-review";
import type { CourseActionState } from "@/src/features/courses/shared/types/action-state";
import type { CourseImport, ImportError } from "@/src/infrastructure/processing/import-contract";
import { publishCourse } from "../actions/publish-course";
import { reviewCourseDraft } from "../actions/review-course-draft";
import { saveCourseWorkspace } from "../actions/save-course-workspace";
import type { readCourseDraft, readCourseDraftChoices } from "../queries/get-course-draft.server";
import type { DraftLessonInput } from "../schemas/course-draft.schema";
import { draftQuestion } from "@/src/features/assessments/schemas/draft-question.schema";
import { COURSE_WORKSPACE_TOO_LARGE, courseWorkspaceFitsSave } from "../schemas/course-workspace-limit";
import { CourseReview, type EditorDestination, type EditorTab, type ReviewAssessment } from "./course-review";
import { CourseStudentPreview } from "./course-student-preview";
import { CourseDetailsFields } from "./course-details-fields";
import { EditorLayout } from "./editor-layout";
import { LessonEditor } from "./lesson-editor";
import { LessonOutline } from "./lesson-outline";
import { courseWorkspaceSaveRequest, firstSaveReceipt, keepPendingSave, markWorkingCopyEntry, readWorkingCopy, revisionContextMatches, revisionPatch, workingCopyKey, writeWorkingCopy, type CourseDetails, type EditorLocation, type WorkingCopy, type WorkspaceCourseFields } from "./course-working-copy";
import { uploadLessonMedia, VideoLessonEditor, type LessonMedia, type PendingLessonMedia } from "./video-lesson-editor";
import layout from "./editor-layout.module.css";
import { admitDraftGeneration } from "../generation/actions";
import { DraftGenerationChat } from "../generation/chat";
import { revisionDisplayFields } from "../generation/proposal-card";
import { readDraftRevisionSource } from "../generation/revision-actions";
import type { RevisionFields, RevisionProposal, RevisionTarget, RevisionWorkingTarget } from "../generation/revision-contract";
import { sameRevisionTarget } from "../generation/revision-target";
import { GenerationSourcePanel } from "../generation/source-panel";
import { GenerationWorkspace } from "../generation/workspace";
import { useGenerationStatus } from "../generation/use-generation-status";
import type { GenerationChat, GenerationInput, GenerationStatus, QuestionType } from "../generation/contract";

type Draft = NonNullable<Awaited<ReturnType<typeof readCourseDraft>>>;
type DraftChoices = NonNullable<Awaited<ReturnType<typeof readCourseDraftChoices>>>;
type InitialGeneration = { chat?: GenerationChat; job?: GenerationStatus | null };
type PendingMedia = Record<string, Partial<Record<LessonMedia, PendingLessonMedia>>>;

const importTab = "Upload and extract text";
const textTabs: readonly EditorTab[] = ["Lessons", importTab, "Assessments", "Review"];
const videoTabs: readonly EditorTab[] = ["Lessons", "Assessments", "Review"];
const importPanelId = "editor-panel-Upload-and-extract-text";
const idle = { status: "idle" } as const;
const subscribe = () => () => {};
const clientSnapshot = () => true;
const serverSnapshot = () => false;
const savedCourseLocations = new Map<string, EditorLocation>();

function versionForm(id: string, revision: number) {
  const form = new FormData();
  form.set("version_id", id);
  form.set("draft_revision", String(revision));
  return form;
}

function lessonConfirmation(lessons: readonly DraftLessonInput[]): WorkspaceCourseFields["lesson_confirmation"] {
  return lessons.length > 0 && lessons.every((lesson) => lesson.required_for_completion !== null) ? "student" : "";
}

export function NewCourseEditor({ localId, choices }: { localId: string; choices: DraftChoices }) {
  const hydrated = useSyncExternalStore(subscribe, clientSnapshot, serverSnapshot);
  if (!hydrated) return <PageFallback status="Loading course editor" />;
  return <LocalCourseEditor localId={localId} choices={choices} />;
}

function LocalCourseEditor({ localId, choices }: { localId: string; choices: DraftChoices }) {
  const router = useRouter();
  const storageKey = workingCopyKey(choices.professorId, localId);
  const [local] = useState(() => readWorkingCopy(storageKey));
  const receipt = local && "savedVersionId" in local ? local : undefined;
  useEffect(() => {
    if (!receipt) return;
    if (receipt.location) savedCourseLocations.set(workingCopyKey(choices.professorId, receipt.savedVersionId), receipt.location);
    router.replace(PATHS.PROFESSOR.COURSE(receipt.savedVersionId));
  }, [choices.professorId, receipt, router]);

  if (receipt) return <PageFallback status="Opening saved draft" />;
  if (!local || !("course" in local) || !local.course || local.version_id !== null) return (
    <div className="grid gap-3">
      <h1>Draft unavailable in this tab</h1>
      <Link href={PATHS.PROFESSOR.HOME} className={text.textLink}>Your courses</Link>
    </div>
  );

  const draft: Draft = {
    ...choices,
    course: {
      id: localId, course_id: localId, format: local.format, title: local.course.title, summary: local.course.summary,
      version_number: 1, draft_revision: 1, reviewed_revision: null, completion_policy: null, published_at: null,
    },
    availability: "unpublished", publishedVersion: null, lessons: [], assessments: [], lessonSources: {},
    topicIds: [], specialisationIds: [], prerequisiteIds: [],
    publicationChecks: { courseReviewed: false, lessonRequirementsSet: false, assessmentReviewComplete: false },
  };
  return <CourseWorkspace draft={draft} initialImport={null} storageKey={storageKey} initialWork={local} isNew />;
}

export function CourseEditor({ draft, initialImport, confirmForGeneration, initialGeneration }: {
  draft: Draft;
  initialImport: CourseImport | ImportError | null;
  confirmForGeneration?: GenerationConfirmation["confirm"];
  initialGeneration?: InitialGeneration;
}) {
  const hydrated = useSyncExternalStore(subscribe, clientSnapshot, serverSnapshot);
  const storageKey = workingCopyKey(draft.professorId, draft.course.id);
  const available = hydrated ? readWorkingCopy(storageKey) : null;
  return <CourseWorkspace key={String(hydrated)} draft={draft} initialImport={initialImport} storageKey={storageKey}
    confirmForGeneration={confirmForGeneration} initialGeneration={initialGeneration}
    initialWork={available && "format" in available ? available : null}
    initialLocation={hydrated ? savedCourseLocations.get(storageKey) ?? (available && "format" in available ? available.location : undefined) : undefined} />;
}

function CourseWorkspace({ draft, initialImport, initialWork, initialLocation, isNew = false, storageKey, confirmForGeneration, initialGeneration }: {
  draft: Draft;
  initialImport: CourseImport | ImportError | null;
  initialWork: WorkingCopy | null;
  initialLocation?: EditorLocation;
  isNew?: boolean;
  storageKey: string;
  confirmForGeneration?: GenerationConfirmation["confirm"];
  initialGeneration?: InitialGeneration;
}) {
  const { course, lessons, assessments } = draft;
  const router = useRouter();
  const showToast = useToast();
  const [tab, setTab] = useState<EditorTab>(initialLocation?.tab ?? "Lessons");
  const [companionOpen, setCompanionOpen] = useState(false);
  const [previewLessonId, setPreviewLessonId] = useState<string>();
  const [selectedLessonId, setSelectedLessonId] = useState(initialLocation?.lessonId);
  const [selectedAssessmentId, setSelectedAssessmentId] = useState(initialLocation?.assessmentId);
  const [selectedQuestionId, setSelectedQuestionId] = useState(initialLocation?.questionId);
  const [working, setWorking] = useState(initialWork);
  const [hasSavedFirst, setHasSavedFirst] = useState(false);
  const [storageUnavailable, setStorageUnavailable] = useState(false);
  const [pendingMedia, setPendingMedia] = useState<PendingMedia>({});
  const [publicationPrerequisiteError, setPublicationPrerequisiteError] = useState<string>();
  const [resolvedSourceConflict, setResolvedSourceConflict] = useState<string>();
  const [dialogDetails, setDialogDetails] = useState<CourseDetails>();
  const [importAdmissionPending, setImportAdmissionPending] = useState(false);
  const [draftBeforeImportRefresh, setDraftBeforeImportRefresh] = useState<Draft["course"]>();
  const [isRefreshingImportDraft, startImportDraftRefresh] = useTransition();
  const draftOperationPending = useRef(false);
  const tabButtons = useRef<Partial<Record<EditorTab, HTMLButtonElement>>>({});
  const detailsDialog = useRef<HTMLDialogElement>(null);
  const deletionDialog = useRef<HTMLDialogElement>(null);
  const focusAfterSwitch = useRef<string>(undefined);
  const dialogOpener = useRef<HTMLElement>(null);
  const currentLocation = useRef<EditorLocation>({ tab: "Lessons" });

  const [restoredLocation] = useState(initialLocation);
  useEffect(() => {
    if (restoredLocation) savedCourseLocations.delete(storageKey);
    markWorkingCopyEntry(storageKey);
    document.getElementById("course-editor-title")?.focus();
  }, [restoredLocation, storageKey]);

  const dirty = Boolean(working && !hasSavedFirst);
  const courseEdits = working?.course;
  const savedLessons = lessons.map(({ id, title, body_markdown, required_for_completion, video_file_id,
    caption_file_id, transcript_markdown }) => ({
    id, title, body_markdown, required_for_completion, video_file_id, caption_file_id, transcript_markdown,
  }));
  const editedLessons: DraftLessonInput[] = courseEdits?.lessons ?? savedLessons;
  const generationBlockedReason = lessons.length || assessments.length
    ? "Draft generation is available before a lesson or assessment is saved."
    : editedLessons.length || working?.assessments.length
      ? "Resolve unsaved lesson or assessment edits before generating a draft."
      : undefined;
  const incomingChat = initialGeneration?.chat;
  const [chatUpdate, setChatUpdate] = useState<{ chat: GenerationChat; serverSnapshot: GenerationChat | undefined }>();
  const chat = incomingChat && incomingChat !== chatUpdate?.serverSnapshot &&
    incomingChat.revision >= (chatUpdate?.chat.revision ?? -1) ? incomingChat : chatUpdate?.chat;

  function setChat(next: GenerationChat) {
    setChatUpdate((previous) => {
      if (next.revision < Math.max(previous?.chat.revision ?? -1, incomingChat?.revision ?? -1)) return previous;
      return { chat: next, serverSnapshot: incomingChat };
    });
  }
  const chatPanel = useRef<HTMLElement>(null);
  const [chatTarget, setChatTarget] = useState<RevisionTarget>();
  const [revisionDecisionPending, setRevisionDecisionPending] = useState(false);
  const [draftPane, setDraftPane] = useState<"chat" | "editor">("editor");
  const focusChat = useRef(false);
  useLayoutEffect(() => {
    if (draftPane !== "chat" || !focusChat.current) return;
    focusChat.current = false;
    (chatPanel.current?.querySelector<HTMLTextAreaElement>("textarea:enabled") ?? chatPanel.current?.querySelector("h2"))?.focus();
  }, [draftPane]);
  const [unconfirmedGeneration, setUnconfirmedGeneration] = useState<{
    input: GenerationInput;
    types: readonly QuestionType[];
  }>();
  const { job, setJob, statusUnavailable, retryStatus } = useGenerationStatus(
    course.id, initialGeneration?.job, initialGeneration !== undefined, lessons.length > 0 || assessments.length > 0,
  );
  const activeGeneration = job?.state === "queued" || job?.state === "running";
  const hasOlderEdits = dirty && working?.draft_revision !== course.draft_revision;
  const generationConfig: GenerationConfirmation | undefined = initialGeneration ? {
    async confirm(changes) {
      const request = unconfirmedGeneration ?? (chat?.types.length ? {
        input: { ...changes, draftId: course.id, preferenceRevision: chat.revision, requestKey: crypto.randomUUID() },
        types: chat.types,
      } : undefined);
      if (!request) return {
        status: "error", code: "INVALID_INPUT", request_id: crypto.randomUUID(),
        message: "Choose question types in mock chat before generating a draft.",
      };
      try {
        const result = await admitDraftGeneration(request.input);
        if (result.status === "success") {
          setJob(result.job);
          setUnconfirmedGeneration(undefined);
          return { status: "saved", review: result.review };
        }
        setUnconfirmedGeneration(result.code === "UNAVAILABLE" ? request : undefined);
        if (result.code === "STALE_REVISION") void retryStatus();
        return result;
      } catch {
        setUnconfirmedGeneration(request);
        return {
          status: "error", code: "UNAVAILABLE", request_id: request.input.requestKey,
          message: "This generation request could not be confirmed.",
        };
      }
    },
    blockedReason: generationBlockedReason ?? (activeGeneration
      ? `${job?.dispatch_mode === "live" ? "OpenAI" : "Mock"} draft generation is in progress.` : undefined),
    types: unconfirmedGeneration?.types ?? chat?.types ?? [],
    isUnconfirmed: Boolean(unconfirmedGeneration),
    retry: job?.state === "failed",
    onChooseTypes() {
      if (draftPane === "editor") {
        focusChat.current = true;
        setDraftPane("chat");
      } else {
        (chatPanel.current?.querySelector<HTMLTextAreaElement>("textarea:enabled") ?? chatPanel.current?.querySelector("h2"))?.focus();
      }
    },
  } : confirmForGeneration && { confirm: confirmForGeneration, blockedReason: generationBlockedReason };
  const format = course.format === "video" ? "video" : "text";
  const tabs = format === "text" ? textTabs : videoTabs;
  const courseFields: WorkspaceCourseFields = courseEdits ?? {
    title: course.title ?? "", summary: course.summary ?? "", lessons: savedLessons,
    lesson_confirmation: lessonConfirmation(lessons), topic_ids: draft.topicIds,
    specialisation_ids: draft.specialisationIds, prerequisite_course_ids: draft.prerequisiteIds,
  };
  const lesson = editedLessons.find(({ id }) => id === selectedLessonId) ?? editedLessons[0];
  const savedLesson = lessons.find(({ id }) => id === lesson?.id);
  const lessonSources = savedLesson && draft.lessonSources[savedLesson.id];
  const pendingSource = savedLesson ? undefined : lesson?.source_ref;
  const changedLessonIds = new Set(courseEdits ? lessons.filter((saved) => {
    const edit = editedLessons.find(({ id }) => id === saved.id);
    const files = working?.files[saved.id];
    return edit && ((edit.title === null ? null : edit.title.trim()) !== saved.title || edit.body_markdown !== saved.body_markdown ||
      edit.transcript_markdown !== saved.transcript_markdown || files?.video || files?.caption);
  }).map(({ id }) => id) : []);
  const selectedMedia = Object.fromEntries(Object.entries(working?.files ?? {}).map(([id, selections]) => [id, {
    video: selections.video?.uploadedId || pendingMedia[id]?.video ? selections.video : undefined,
    caption: selections.caption?.uploadedId || pendingMedia[id]?.caption ? selections.caption : undefined,
  }]));
  const missingFiles = editedLessons.flatMap((item) => (["video", "caption"] as const).flatMap((kind) => {
    const selection = working?.files[item.id]?.[kind];
    return selection && !selection.uploadedId && !pendingMedia[item.id]?.[kind] ? [{ lesson: item, kind, selection }] : [];
  }));
  const currentAssessments: ReviewAssessment[] = [
    ...assessments.filter(({ id }) => !working?.deleted_assessment_ids.includes(id)).map((saved) => {
      const fields = working?.assessments.find(({ id }) => id === saved.id);
      return { id: saved.id, fields: fields ?? savedAssessmentFields(saved),
        reviewed: !fields && saved.reviewed_revision === saved.draft_revision &&
          !saved.questions.some(({ lesson_ids }) => lesson_ids.some((id) => changedLessonIds.has(id))) };
    }),
    ...(working?.assessments ?? []).filter(({ id }) => !assessments.some((saved) => saved.id === id))
      .map(({ id, ...fields }) => ({ id, fields, reviewed: false })),
  ];
  const assessment = currentAssessments.find(({ id }) => id === selectedAssessmentId) ?? currentAssessments.at(-1);
  const assessmentFields = assessment?.fields;
  const savedAssessment = assessments.find(({ id }) => id === assessment?.id);
  const generatedTargets = chat?.generatedTargets ?? incomingChat?.generatedTargets ?? [];
  const canRevise = (job?.state === "succeeded" || generatedTargets.length > 0) && (lessons.length > 0 || assessments.length > 0);
  const generatedLabels = generatedTargets.flatMap((target) => {
    const fields = targetFields(target);
    if (!fields) return [];
    const label = "title" in fields ? fields.title : fields.prompt;
    const savedLabel = target.kind === "lesson" ? lessons.find(({ id }) => id === target.lessonId)?.title
      : assessments.find(({ id }) => id === target.assessmentId)?.questions.find(({ id }) => id === target.questionId)?.prompt;
    const isOverride = Boolean(label?.trim() && label !== savedLabel);
    return [{ target, isOverride, label: (label?.trim() || (target.kind === "lesson" ? "Untitled lesson" : "Untitled question")).slice(0, 2_000) }];
  });
  useLayoutEffect(() => {
    currentLocation.current = { tab, lessonId: lesson?.id, assessmentId: assessment?.id, questionId: selectedQuestionId || undefined };
  }, [tab, lesson?.id, assessment?.id, selectedQuestionId]);
  const blockers = currentAssessments.flatMap(({ id: assessmentId, fields }) => fields.questions.flatMap(
    (question, index) => question.lesson_ids.map((lessonId) => ({
      lessonId, assessmentId, questionId: question.id,
      label: `${fields.title || "Untitled assessment"} · ${questionLabel(question, index)}`,
    })),
  ));

  function targetFields(target: RevisionTarget): RevisionFields | undefined {
    if (target.kind === "lesson") {
      const item = editedLessons.find(({ id }) => id === target.lessonId);
      if (item) return { title: item.title, body_markdown: item.body_markdown ?? null };
      return;
    }
    const item = currentAssessments.find(({ id }) => id === target.assessmentId)?.fields.questions
      .find(({ id }) => id === target.questionId);
    if (item) return {
      prompt: item.prompt, options: item.options.map(({ id, text }) => ({ id, text })),
      correct_option_id: item.correct_option_id, explanation: item.explanation,
    };
  }

  function getRevisionWorking(target: RevisionTarget): RevisionWorkingTarget | undefined {
    const fields = targetFields(target);
    if (!fields) return;
    const assessmentRevision = target.kind === "lesson" ? null
      : working ? working.assessment_revisions[target.assessmentId]
        : assessments.find(({ id }) => id === target.assessmentId)?.draft_revision;
    if (assessmentRevision === undefined) return;
    return { target, fields, draftRevision: working?.draft_revision ?? course.draft_revision, assessmentRevision };
  }

  function applyRevision(proposal: RevisionProposal): boolean {
    const { target } = proposal;
    const context = getRevisionWorking(target);
    if (working?.pending || !context || context.draftRevision !== proposal.draftRevision ||
        context.assessmentRevision !== proposal.assessmentRevision || !revisionContextMatches(context.fields, proposal)) return false;

    const copy = working ?? initialWorkingCopy();
    const applied = { ...copy, applied_proposal_ids: [...new Set([...(copy.applied_proposal_ids ?? []), proposal.id])] };
    const patch = revisionPatch(proposal);
    if (target.kind === "lesson") {
      const next = editedLessons.map((item) => item.id === target.lessonId ? { ...item, ...patch } : item);
      keepWorkingCopy({ ...applied, location: { tab: "Lessons", lessonId: target.lessonId }, course: { ...courseFields, lessons: next } });
      flushSync(() => setDraftPane("editor"));
      requestDestination({ tab: "Lessons", lessonId: target.lessonId, focusId: "lesson-title" });
    } else {
      const destination = currentAssessments.find(({ id }) => id === target.assessmentId);
      const previous = destination?.fields.questions.find(({ id }) => id === target.questionId);
      if (!destination || !previous) return false;
      const updated = draftQuestion.safeParse({ ...previous, ...patch });
      if (!updated.success) return false;
      const next = { ...destination.fields, id: destination.id, questions: destination.fields.questions.map((item) =>
        item.id === target.questionId ? updated.data : item) };
      const exists = copy.assessments.some(({ id }) => id === next.id);
      keepWorkingCopy({ ...applied, location: { tab: "Assessments", assessmentId: next.id, questionId: target.questionId }, assessments: exists
        ? copy.assessments.map((item) => item.id === next.id ? next : item) : [...copy.assessments, next] });
      flushSync(() => setDraftPane("editor"));
      requestDestination({ tab: "Assessments", assessmentId: target.assessmentId,
        questionId: target.questionId, focusId: "question-editor-heading" });
    }
    showToast("Applied to draft · Unsaved", "success");
    return true;
  }

  function revisionControls(target: RevisionTarget) {
    if (!canRevise || !generatedTargets.some((generated) => sameRevisionTarget(target, generated))) return;
    const fields = targetFields(target);
    if (!fields) return;
    const itemId = target.kind === "lesson" ? target.lessonId : target.questionId;
    return (
      <div className="flex flex-wrap gap-2">
        <GenerationSourcePanel key={itemId} fields={revisionDisplayFields(fields)} load={async () => {
          const result = await readDraftRevisionSource({ draftId: course.id, target });
          return result.status === "success" ? { details: result.source } : { message: result.message };
        }} />
        <Button type="button" onClick={() => {
          setChatTarget(target);
          generationConfig?.onChooseTypes?.();
        }}>Ask chat</Button>
      </div>
    );
  }

  function initialWorkingCopy(): WorkingCopy {
    return {
      format, version_id: course.id, draft_revision: course.draft_revision,
      assessment_revisions: Object.fromEntries(assessments.map(({ id, draft_revision }) => [id, draft_revision])),
      course: null, assessments: [], deleted_assessment_ids: [], files: {},
    };
  }

  function keepWorkingCopy(next: WorkingCopy | null) {
    const persisted = writeWorkingCopy(storageKey, next);
    setWorking(next);
    setStorageUnavailable(!persisted);
    return persisted;
  }

  function changeCourse(changes: Partial<WorkspaceCourseFields>, files?: WorkingCopy["files"]) {
    const copy = working ?? initialWorkingCopy();
    const fields = { ...courseFields, ...changes };
    fields.lesson_confirmation = lessonConfirmation(fields.lessons);
    keepWorkingCopy({ ...copy, course: fields, files: files ?? copy.files });
  }

  function changeAssessment(changes: Partial<AssessmentFields>) {
    if (!assessment) return;
    const copy = working ?? initialWorkingCopy();
    const updated = { ...assessment.fields, ...changes, id: assessment.id };
    const existing = copy.assessments.some(({ id }) => id === assessment.id);
    keepWorkingCopy({
      ...copy,
      assessments: existing ? copy.assessments.map((item) => item.id === assessment.id ? updated : item) : [...copy.assessments, updated],
    });
  }

  function editLesson(change: Partial<Pick<DraftLessonInput, "title" | "body_markdown" | "transcript_markdown" | "source_ref">>) {
    if (!lesson) {
      addLesson(change);
      return;
    }
    changeCourse({ lessons: editedLessons.map((item) => item.id === lesson.id ? { ...item, ...change } : item) });
  }

  function selectMedia(kind: LessonMedia, file: File) {
    const added = lesson ?? {
      id: crypto.randomUUID(), title: "", body_markdown: null, required_for_completion: null,
    };
    const files = working?.files ?? {};
    setPendingMedia((previous) => ({ ...previous, [added.id]: { ...previous[added.id], [kind]: { file } } }));
    changeCourse({ lessons: lesson ? editedLessons : [added] }, {
      ...files, [added.id]: { ...files[added.id], [kind]: { name: file.name } },
    });
    if (!lesson) setSelectedLessonId(added.id);
  }

  async function attachSelectedMedia(copy: WorkingCopy): Promise<WorkingCopy | null> {
    if (!copy.course || copy.version_id === null || !Object.keys(copy.files).length) return copy;
    const prepared: DraftLessonInput[] = [];
    let files = { ...copy.files };
    for (const item of copy.course.lessons) {
      const updated = { ...item };
      for (const kind of ["video", "caption"] as const) {
        const selection = files[item.id]?.[kind];
        if (!selection) continue;
        let mediaId = selection.uploadedId;
        if (!mediaId) {
          const selected = pendingMedia[item.id]?.[kind];
          if (!selected) {
            setTab("Lessons");
            setSelectedLessonId(item.id);
            focusAfterSwitch.current = `lesson-${kind}`;
            return null;
          }
          const upload = await uploadLessonMedia(copy.version_id, kind, selected.file);
          if ("error" in upload) {
            setPendingMedia((previous) => ({ ...previous, [item.id]: { ...previous[item.id], [kind]: { file: selected.file, error: upload.error } } }));
            setTab("Lessons");
            setSelectedLessonId(item.id);
            focusAfterSwitch.current = `lesson-${kind}`;
            return null;
          }
          mediaId = upload.id;
          files = { ...files, [item.id]: { ...files[item.id], [kind]: { ...selection, uploadedId: mediaId } } };
          keepWorkingCopy({ ...copy, files });
        }
        if (kind === "video") updated.video_file_id = mediaId;
        else updated.caption_file_id = mediaId;
      }
      prepared.push(updated);
    }
    return { ...copy, course: { ...copy.course, lessons: prepared }, files };
  }

  function selectLesson(id: string) {
    setCompanionOpen(false);
    setSelectedLessonId(id);
    if (id === lesson?.id) document.getElementById("lesson-title")?.focus();
    else focusAfterSwitch.current = "lesson-title";
  }

  function openImport() {
    requestDestination({ tab: importTab, focusId: importPanelId });
  }

  function addLesson(changes?: Partial<Pick<DraftLessonInput, "title" | "body_markdown" | "transcript_markdown" | "source_ref">>) {
    const added: DraftLessonInput = {
      id: crypto.randomUUID(), title: "", body_markdown: course.format === "video" ? null : "",
      required_for_completion: null, ...changes,
    };
    changeCourse({ lessons: [...editedLessons, added] });
    selectLesson(added.id);
  }

  function selectQuestion(id: string) {
    flushSync(() => setSelectedQuestionId(id));
    document.getElementById("question-editor-heading")?.focus();
  }

  function openDetails(opener: HTMLElement, field = "course-title") {
    dialogOpener.current = opener;
    const { title, summary, topic_ids, specialisation_ids } = courseFields;
    flushSync(() => setDialogDetails({ title, summary, topic_ids, specialisation_ids }));
    detailsDialog.current?.showModal();
    document.getElementById(field)?.focus();
  }

  function requestDestination(target: EditorDestination, opener?: HTMLElement) {
    if ("detailsField" in target) {
      if (opener && !editingDisabled) openDetails(opener, target.detailsField);
      return;
    }
    setCompanionOpen(false);
    if (target.assessmentId) {
      setSelectedAssessmentId(target.assessmentId);
      setSelectedQuestionId(target.questionId);
    }
    if (target.lessonId) setSelectedLessonId(target.lessonId);
    const changesSelection = (target.lessonId && target.lessonId !== lesson?.id) ||
      (target.assessmentId && target.assessmentId !== assessment?.id) ||
      (target.questionId && target.questionId !== selectedQuestionId);
    const focusId = target.focusId ?? `editor-tab-${target.tab.replaceAll(" ", "-")}`;
    if (target.tab === tab && !changesSelection && !revisionDecisionPending && !draftOperationPending.current) document.getElementById(focusId)?.focus();
    else focusAfterSwitch.current = focusId;
    setTab(target.tab);
  }

  function handleTabKey(event: KeyboardEvent<HTMLButtonElement>, current: EditorTab) {
    const index = tabs.indexOf(current);
    const directions: Partial<Record<string, EditorTab>> = {
      Home: "Lessons", End: "Review",
      ArrowLeft: tabs[(index + tabs.length - 1) % tabs.length],
      ArrowRight: tabs[(index + 1) % tabs.length],
    };
    const target = directions[event.key];
    if (!target) return;
    event.preventDefault();
    tabButtons.current[target]?.focus();
  }

  async function saveWorkspace(): Promise<CourseActionState> {
    if (!working || hasSavedFirst) return idle;
    let copy = working;
    if (!working.pending) {
      const prepared = await attachSelectedMedia(working);
      if (!prepared) return idle;
      const prerequisiteIds = prepared.course?.prerequisite_course_ids;
      const includePrerequisites = prepared.version_id === null || Boolean(prerequisiteIds &&
        (prerequisiteIds.length !== draft.prerequisiteIds.length || prerequisiteIds.some((id) => !draft.prerequisiteIds.includes(id))));
      copy = { ...prepared, pending: { requestKey: crypto.randomUUID(), includePrerequisites } };
    }
    const request = courseWorkspaceSaveRequest(copy, draft.professorId);
    if (!request) return idle;
    if (!courseWorkspaceFitsSave(request)) {
      if (working.pending) keepWorkingCopy({ ...working, pending: undefined });
      return {
        status: "error", code: "INVALID_INPUT", request_id: request.request_key,
        message: COURSE_WORKSPACE_TOO_LARGE,
      };
    }
    // Persist the exact request before sending it. A disconnected response may have committed.
    const persisted = keepWorkingCopy(copy);
    if (!persisted) {
      if (!working.pending) keepWorkingCopy({ ...copy, pending: undefined });
      return {
        status: "error", code: "INVALID_INPUT", request_id: request.request_key,
        message: "Free up browser session storage or allow the site to store session data, then save again. Your edits are still open.",
      };
    }

    let result: Awaited<ReturnType<typeof saveCourseWorkspace>>;
    try {
      result = await saveCourseWorkspace(request);
    } catch {
      return {
        status: "error", code: "UNAVAILABLE", request_id: request.request_key,
        message: "The draft save could not be confirmed. Select Save draft again to safely retry.",
      };
    }
    if (result.status === "error") {
      if (!keepPendingSave(result.code, Boolean(working.pending))) keepWorkingCopy({ ...copy, pending: undefined });
      const fieldErrors = result.field_errors ?? {};
      const assessmentError = Object.keys(fieldErrors).find((field) => field.startsWith("assessments."));
      if (assessmentError) {
        const [, id, field] = assessmentError.split(".");
        setTab("Assessments");
        setSelectedAssessmentId(id);
        setSelectedQuestionId(undefined);
        const targets: Record<string, string> = {
          title: "assessment-title", questions: "question-editor-heading", passing_percentage: "passing-percentage",
          attempt_limit: "attempt-limit", feedback: "feedback-timing", assessment_required: "assessment-required",
        };
        focusAfterSwitch.current = targets[field];
      }
      if (result.code === "STALE_REVISION" && (fieldErrors.source_ref || fieldErrors["course.source_ref"])) {
        setSelectedLessonId(copy.course?.lessons.find(({ source_ref }) => source_ref)?.id);
        setTab(importTab);
      }
      return result;
    }
    setPublicationPrerequisiteError(undefined);
    setPendingMedia({});
    if (isNew) {
      const receipt = firstSaveReceipt(result, currentLocation.current);
      if (receipt.location) savedCourseLocations.set(workingCopyKey(draft.professorId, result.version_id), receipt.location);
      const persisted = writeWorkingCopy(storageKey, receipt);
      setStorageUnavailable(!persisted);
      setHasSavedFirst(true);
      router.replace(PATHS.PROFESSOR.COURSE(result.version_id));
    } else {
      if (assessment) setSelectedAssessmentId(result.assessment_ids[assessment.id] ?? assessment.id);
      keepWorkingCopy(null);
    }
    if (canRevise) {
      const included = new Set(result.saved_proposal_ids ?? []);
      if (chat && included.size) setChat({ ...chat, turns: chat.turns.map((turn) => {
        const proposal = turn.revisionReply?.proposal;
        return proposal && turn.revisionReply && included.has(proposal.id)
          ? { ...turn, revisionReply: { ...turn.revisionReply, proposal: { ...proposal, status: "saved" } } } : turn;
      }) });
      router.refresh();
    }
    showToast(result.message, "success");
    return result;
  }

  function addAssessment() {
    const id = crypto.randomUUID();
    const copy = working ?? initialWorkingCopy();
    keepWorkingCopy({ ...copy, assessments: [...copy.assessments, {
      id, title: "", questions: [], passing_percentage: "", attempt_limit: "", feedback: "", assessment_required: "",
    }] });
    setSelectedAssessmentId(id);
    setSelectedQuestionId(undefined);
    focusAfterSwitch.current = "assessment-title";
  }

  function deleteAssessment() {
    if (!assessment) return;
    const copy = working ?? initialWorkingCopy();
    const remaining = copy.assessments.filter(({ id }) => id !== assessment.id);
    const removed = Object.hasOwn(copy.assessment_revisions, assessment.id)
      ? [...copy.deleted_assessment_ids, assessment.id] : copy.deleted_assessment_ids;
    keepWorkingCopy(!copy.course && remaining.length === 0 && removed.length === 0
      ? null : { ...copy, assessments: remaining, deleted_assessment_ids: removed });
    setSelectedAssessmentId(undefined);
    setSelectedQuestionId(undefined);
    dialogOpener.current = null;
    deletionDialog.current?.close();
    document.getElementById("add-assessment")?.focus();
  }

  const [state, act, pending] = useActionState(async (previous: CourseActionState, form: FormData): Promise<CourseActionState> => {
    if (draftOperationPending.current) return previous;
    switch (form.get("intent")) {
      case "save-workspace":
        draftOperationPending.current = true;
        try {
          return await saveWorkspace();
        } finally {
          draftOperationPending.current = false;
        }
      case "review-assessment": {
        if (!savedAssessment || dirty || isNew) return previous;
        const assessmentForm = versionForm(savedAssessment.id, savedAssessment.draft_revision);
        assessmentForm.set("course_version_id", course.id);
        const result = await reviewAssessmentDraft(previous, assessmentForm);
        if (result.status === "success") showToast(result.message, "success");
        return result;
      }
      case "review-course": {
        if (dirty || isNew) return previous;
        const result = await reviewCourseDraft(previous, versionForm(course.id, course.draft_revision));
        if (result.status === "success") showToast(result.message, "success");
        return result;
      }
      case "publish": {
        if (dirty || isNew) return previous;
        const courseForm = versionForm(course.id, course.draft_revision);
        courseForm.set("assessment_revisions", JSON.stringify(
          Object.fromEntries(assessments.map((version) => [version.id, version.draft_revision])),
        ));
        const result = await publishCourse(previous, courseForm);
        if (result.status === "success") showToast(result.message, "success");
        if (result.status === "error") setPublicationPrerequisiteError(result.field_errors?.prerequisite_course_ids);
        return result;
      }
      default:
        return previous;
    }
  }, idle);

  useEffect(() => {
    if (pending || revisionDecisionPending || !focusAfterSwitch.current) return;
    const target = document.getElementById(focusAfterSwitch.current);
    if (!target || target.matches(":disabled")) return;
    target.focus();
    focusAfterSwitch.current = undefined;
  }, [pending, revisionDecisionPending, tab, dirty, previewLessonId, selectedLessonId, selectedAssessmentId, selectedQuestionId, assessment?.id]);

  if (hasSavedFirst) return <PageFallback status="Opening saved draft" />;

  const editingDisabled = pending || revisionDecisionPending || Boolean(working?.pending);

  function beginImportAdmission() {
    if (editingDisabled || draftOperationPending.current) return false;
    draftOperationPending.current = true;
    setImportAdmissionPending(true);
    return true;
  }

  function endImportAdmission() {
    draftOperationPending.current = false;
    setImportAdmissionPending(false);
  }

  const assessmentComplete = assessmentFields && assessmentFields.title.trim() &&
    assessmentFields.questions.length > 0 && assessmentFields.questions.every((question) => !questionMissingFields(question).length) &&
    assessmentPolicyReady(assessmentFields);
  const prerequisites = draft.prerequisiteChoices.map(({ id, title }) => ({ id, name: title }));
  const unavailablePrerequisites = courseFields.prerequisite_course_ids.filter((id) => !prerequisites.some((choice) => choice.id === id));
  const errors = state.status === "error" ? state.field_errors : undefined;
  const sourceError = errors?.source_ref ?? errors?.["course.source_ref"];
  const sourceConflictId = state.status === "error" && state.code === "STALE_REVISION" && sourceError
    ? state.request_id : undefined;
  const hasSourceConflict = Boolean(sourceConflictId && sourceConflictId !== resolvedSourceConflict
    && editedLessons.some(({ source_ref }) => source_ref));
  const prerequisiteError = publicationPrerequisiteError ?? errors?.prerequisite_course_ids ?? errors?.["course.prerequisite_course_ids"];
  const assessmentErrors = assessment && errors ? Object.fromEntries(Object.entries(errors)
    .filter(([field]) => field.startsWith(`assessments.${assessment.id}.`))
    .map(([field, message]) => [field.split(".")[2], message])) : undefined;
  const lessonCount = editedLessons.length;
  const toggleCompanion = () => setCompanionOpen((open) => !open);
  const assessmentTitle = assessmentFields?.title.trim() || "Untitled assessment";

  return (
    <>
      <div className="min-w-0" hidden={Boolean(previewLessonId)}>
        <Link href={PATHS.PROFESSOR.HOME} className={text.textLink}>← Your courses</Link>
        <div className={layout.courseHeader}>
          <div className={layout.courseIdentity}>
            <h1 id="course-editor-title" tabIndex={-1}>{courseFields.title || "Untitled course"}</h1>
            <p role="status" className={layout.summary}>
              {pending && dirty ? "Saving draft" : dirty ? "Unsaved changes" : "Draft saved"}
            </p>
            {draft.publishedVersion && (
              <div className={layout.headerActions}>
                <StatusChip tone="neutral">Draft · Version {course.version_number}</StatusChip>
                <Link href={PATHS.PROFESSOR.COURSE(draft.publishedVersion.id)} className={text.textLink}>
                  {draft.availability === "published" ? "Live version" : "Published version"} {draft.publishedVersion.version_number}
                </Link>
              </div>
            )}
          </div>
          <form action={act} className={layout.headerActions}>
            <button type="button" className={buttonClass} data-variant="secondary" aria-haspopup="dialog"
              disabled={editingDisabled} onClick={(event) => openDetails(event.currentTarget)}>Edit course details</button>
            <Button id="save-course-workspace" type="submit" name="intent" value="save-workspace" variant="primary"
              disabled={!dirty || pending || importAdmissionPending || revisionDecisionPending} pending={pending && dirty} pendingMessage="Saving draft">Save draft</Button>
          </form>
        </div>
        {initialGeneration && <div className="mb-4 grid gap-2">
          {job && <p role="status">{generationMessage(job, hasOlderEdits)}</p>}
          {statusUnavailable && <div>
            <p role="status">Generation status could not be loaded.</p>
            <Button type="button" onClick={() => void retryStatus()}>Check generation status</Button>
          </div>}
        </div>}
      </div>
      <GenerationWorkspace enabled={Boolean(initialGeneration)} hidden={Boolean(previewLessonId)}
        pane={draftPane} onPaneChange={setDraftPane}
        chat={<DraftGenerationChat draftId={course.id} chat={chat} onChange={setChat} panelRef={chatPanel}
          revision={canRevise ? {
            target: chatTarget, labels: generatedLabels, appliedIds: working?.applied_proposal_ids ?? [],
            disabled: editingDisabled || importAdmissionPending,
            getWorking: getRevisionWorking, onClearTarget: () => setChatTarget(undefined), onApply: applyRevision,
            onBeginDecision: () => {
              if (editingDisabled || draftOperationPending.current) return false;
              draftOperationPending.current = true;
              setRevisionDecisionPending(true);
              return true;
            },
            onEndDecision: () => {
              draftOperationPending.current = false;
              setRevisionDecisionPending(false);
            },
          } : undefined} />}>
        <div role="tablist" aria-label="Course editor" className={layout.tabs}>
          {tabs.map((item) => (
            <button key={item} id={`editor-tab-${item.replaceAll(" ", "-")}`}
              ref={(element) => { if (element) tabButtons.current[item] = element; }}
              type="button" role="tab" aria-selected={item === tab} aria-controls={`editor-panel-${item.replaceAll(" ", "-")}`}
              tabIndex={item === tab ? 0 : -1} onClick={(event) => requestDestination({ tab: item }, event.currentTarget)}
              onKeyDown={(event) => handleTabKey(event, item)}
              className={layout.tab}>
              {item}
            </button>
          ))}
        </div>
        <div className="min-w-0">
          {storageUnavailable && <p role="alert">This browser could not store your edits for refresh. Keep this tab open and free up session storage.</p>}
          {missingFiles.length > 0 && <ul className="mb-3 text-sm text-warning" aria-label="Lesson files to select again">
            {missingFiles.map(({ lesson: item, kind, selection }) => (
              <li key={`${item.id}-${kind}`}>
                <button type="button" className={text.textLink} onClick={(event) => requestDestination({
                  tab: "Lessons", lessonId: item.id, focusId: `lesson-${kind}`,
                }, event.currentTarget)}>
                  Select {selection.name} again for {item.title?.trim() || `Lesson ${editedLessons.indexOf(item) + 1}`}
                </button>
              </li>
            ))}
          </ul>}
          {!pending && working?.pending && <p className="mb-3 text-sm text-warning">Select Save draft again to confirm the previous save before making more edits.</p>}
          {!pending && state.status === "error" && (sourceConflictId ? hasSourceConflict && (
              <div className="phase-one-error-summary" key={sourceConflictId}>
                <Feedback id="lesson-source-conflict" kind="error" focus>{sourceError}</Feedback>
                <CourseFailureReference reference={sourceConflictId} />
              </div>
            ) : <div className="phase-one-error-summary" key={state.request_id}>
              <Feedback kind="error" focus={!assessmentErrors || Object.keys(assessmentErrors).length === 0}>{state.message}</Feedback>
              {errors && <ul>{[...new Set(Object.values(errors))].filter((message) => message !== state.message)
                .map((message) => <li key={message}>{message}</li>)}</ul>}
              {errors?.["course.title"] && <button type="button" className={text.textLink}
                onClick={(event) => openDetails(event.currentTarget)}>Edit the course title</button>}
              {state.code === "AUTHENTICATION_REQUIRED" && (
                <Link href={PATHS.AUTH.SIGN_IN} target="_blank" rel="noopener" className={text.textLink}>Sign in to continue</Link>
              )}
              {state.code === "STALE_REVISION" && !isNew && (
                <div className={layout.headerActions}>
                  <Link href={PATHS.PROFESSOR.COURSE(course.id)} target="_blank" rel="noopener" className={text.textLink}>
                    Open the latest saved draft in a new tab
                  </Link>
                  <Button onClick={() => {
                    if (keepWorkingCopy(null)) window.location.reload();
                  }}>Discard unsaved changes and reload</Button>
                </div>
              )}
              <CourseFailureReference reference={state.request_id} />
            </div>)}
          <div role="tabpanel" id="editor-panel-Lessons" aria-labelledby="editor-tab-Lessons" hidden={tab !== "Lessons"}>
            {tab === "Lessons" && (
              <fieldset disabled={editingDisabled} className="min-w-0">
                <EditorLayout companion={{
                  id: "lesson-outline", title: "Lesson outline", summary: `${lessonCount} ${lessonCount === 1 ? "lesson" : "lessons"}`,
                  open: companionOpen, onToggle: toggleCompanion,
                  children: <>
                    <LessonOutline lessons={editedLessons} selectedId={lesson?.id} onSelect={selectLesson} disabled={editingDisabled}
                      onReorder={(id, position) => {
                        const index = editedLessons.findIndex((item) => item.id === id);
                        if (index < 0 || position < 0 || position >= editedLessons.length || position === index) return;
                        const ordered = [...editedLessons];
                        const [moved] = ordered.splice(index, 1);
                        ordered.splice(position, 0, moved);
                        flushSync(() => {
                          changeCourse({ lessons: ordered });
                          setSelectedLessonId(id);
                        });
                      }}
                      onRemove={(index) => {
                        const removed = editedLessons[index];
                        const remaining = editedLessons.filter((_, itemIndex) => itemIndex !== index);
                        flushSync(() => {
                          const files = { ...working?.files };
                          delete files[removed.id];
                          changeCourse({ lessons: remaining }, files);
                          setPendingMedia((previous) => {
                            const next = { ...previous };
                            delete next[removed.id];
                            return next;
                          });
                          if (removed.id === lesson?.id) {
                            setSelectedLessonId(remaining[Math.max(0, index - 1)]?.id);
                          }
                        });
                        setCompanionOpen(false);
                        document.getElementById(remaining.length || course.format === "video" ? "lesson-title" : "write-first-lesson")?.focus();
                      }}
                      blockers={blockers} onOpenQuestion={(assessmentId, questionId, opener) =>
                        requestDestination({ tab: "Assessments", assessmentId, questionId, focusId: "question-editor-heading" }, opener)} />
                    <div className={layout.actions}>
                      <button type="button" className={buttonClass} data-variant="secondary" onClick={() => addLesson()}>Add lesson</button>
                      {course.format === "text" && (
                        <button type="button" id="toggle-material-import" className={buttonClass} data-variant="secondary"
                          aria-controls={importPanelId}
                          onClick={openImport}>Import materials</button>
                      )}
                    </div>
                  </>,
                }}>
                  <div className="grid min-w-0 gap-4">
                    {lesson && <p className={layout.summary}>Lesson {editedLessons.indexOf(lesson) + 1} of {lessonCount}</p>}
                    {course.format === "video" ? (
                      <VideoLessonEditor title={lesson?.title ?? ""} transcript={lesson?.transcript_markdown ?? ""}
                        savedLesson={savedLesson} files={lesson && pendingMedia[lesson.id]} selections={lesson && working?.files[lesson.id]}
                        saving={pending} needsFirstSave={isNew}
                        onTitleChange={(value) => editLesson({ title: value })}
                        onTranscriptChange={(value) => editLesson({ transcript_markdown: value })}
                        onSelect={selectMedia} />
                    ) : lesson ? (
                      <LessonEditor key={lesson.id} title={lesson.title ?? ""} source={lesson.body_markdown ?? ""} disabled={editingDisabled}
                        onTitleChange={(value) => editLesson({ title: value })}
                        onSourceChange={(value) => editLesson({ body_markdown: value })}
                        onBodyReady={(body) => {
                          if (!editingDisabled && focusAfterSwitch.current === "lesson-body") {
                            body.focus();
                            focusAfterSwitch.current = undefined;
                          }
                        }} />
                    ) : (
                      <div className="grid min-h-56 content-center justify-items-center gap-4 text-center">
                        <h2 className="text-xl font-semibold">Create your first lesson</h2>
                        <div className="flex flex-wrap justify-center gap-2">
                          <button type="button" id="write-first-lesson" className={buttonClass} data-variant="primary"
                            onClick={() => addLesson()}>Write a lesson</button>
                          <button type="button" className={buttonClass} data-variant="secondary"
                            aria-controls={importPanelId}
                            onClick={openImport}>Import teaching materials</button>
                        </div>
                      </div>
                    )}
                    {lesson && format === "text" && revisionControls({ kind: "lesson", lessonId: lesson.id })}
                    {lessonSources && lessonSources.length > 0 &&
                        <LessonSourceDetails key={`source-${savedLesson?.id}`} sources={lessonSources} />}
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
                    {course.format === "text" && lesson && (
                      <div className="flex flex-wrap items-center gap-2 border-t border-border-strong pt-4">
                        <button type="button" id="preview-as-student" className={buttonClass} data-variant="secondary"
                          disabled={pending || dirty} onClick={() => setPreviewLessonId(lesson.id)}>Preview as student</button>
                        {dirty && <p className="text-sm text-muted-foreground">Save draft to preview your latest changes.</p>}
                      </div>
                    )}
                  </div>
                </EditorLayout>
              </fieldset>
            )}
          </div>
          {format === "text" && (
            <div role="tabpanel" id={importPanelId} aria-labelledby="editor-tab-Upload-and-extract-text"
              hidden={tab !== importTab} tabIndex={-1}>
              {isNew ? <p className="mt-3 text-sm">Save draft to import teaching materials.</p>
                : <SourceImport key={course.id} draftId={course.id}
                  draftRevision={course.draft_revision} initialImport={initialImport}
                  isVisible={tab === importTab && !previewLessonId}
                  needsDraftRefresh={draftBeforeImportRefresh === course}
                  isRefreshingDraft={isRefreshingImportDraft}
                  onRefreshDraft={() => {
                    // A completed transition alone does not establish that fresh draft data arrived.
                    setDraftBeforeImportRefresh(course);
                    startImportDraftRefresh(() => router.refresh());
                  }}
                  generation={generationConfig}
                  sourceConflictId={sourceConflictId} sourceToUpdate={hasSourceConflict ? pendingSource : undefined}
                  isSavingDraft={editingDisabled} beginAdmission={beginImportAdmission} endAdmission={endImportAdmission}
                  onUseSource={(text, segmentId, reviewRevision) => {
                    if (editingDisabled) return;
                    const source_ref = { segment_id: segmentId, review_revision: reviewRevision };
                    if (hasSourceConflict && pendingSource?.segment_id === segmentId && pendingSource.review_revision !== reviewRevision) {
                      editLesson({ source_ref });
                      setResolvedSourceConflict(sourceConflictId);
                    } else {
                      addLesson({ body_markdown: text, source_ref });
                    }
                    setTab("Lessons");
                    focusAfterSwitch.current = "lesson-title";
                  }} />}
            </div>
          )}
          <div role="tabpanel" id="editor-panel-Assessments" aria-labelledby="editor-tab-Assessments" hidden={tab !== "Assessments"}>
            {tab === "Assessments" && (
              <form action={act} className={layout.assessmentStack}>
                <fieldset disabled={editingDisabled} className={layout.assessmentStack}>
                  <div className={layout.assessmentNavigator}>
                    <div className={formClasses.field}>
                      <label htmlFor="selected-assessment">Assessment to edit</label>
                      <select id="selected-assessment" value={assessment?.id ?? ""} disabled={!assessment}
                        className={formClasses.input}
                        onChange={(event) => {
                          setSelectedAssessmentId(event.target.value);
                          setSelectedQuestionId(undefined);
                        }}>
                        {!assessment && <option value="">No assessments yet</option>}
                        {currentAssessments.map(({ id, fields }, index) => (
                          <option key={id} value={id}>{fields.title || `Untitled assessment ${index + 1}`}</option>
                        ))}
                      </select>
                    </div>
                    <button type="button" id="add-assessment" className={buttonClass}
                      data-variant={assessment ? "secondary" : "primary"} onClick={addAssessment}>Add assessment</button>
                  </div>
                  {assessmentFields && (
                    <AssessmentEditor fields={assessmentFields} selectedQuestionId={selectedQuestionId}
                      onSelect={selectQuestion} onReorder={setSelectedQuestionId} onChange={changeAssessment} disabled={editingDisabled}
                      topicalChoices={draft.topicChoices}
                      lessonChoices={editedLessons.map(({ id, title }, index) => ({ id, name: title || `Untitled lesson ${index + 1}` }))}
                      errors={assessmentErrors}
                      questionTools={assessment && ((questionId) =>
                        revisionControls({ kind: "question", assessmentId: assessment.id, questionId }))} />
                  )}
                </fieldset>
                {assessment && <div className={layout.headerActions}>
                  <SubmitButton id="confirm-assessment-review" name="intent" value="review-assessment" pendingMessage="Confirming assessment review"
                    disabled={pending || dirty || assessment.reviewed || !assessmentComplete}>Confirm assessment review</SubmitButton>
                  <button type="button" className={text.textLink} aria-haspopup="dialog" disabled={editingDisabled}
                    onClick={(event) => {
                      dialogOpener.current = event.currentTarget;
                      deletionDialog.current?.showModal();
                      document.getElementById("cancel-assessment-deletion")?.focus();
                    }}>Delete assessment draft</button>
                  {assessment.reviewed && <p className="text-sm text-muted-foreground">Reviewed at the current revision.</p>}
                </div>}
              </form>
            )}
          </div>
          <div role="tabpanel" id="editor-panel-Review" aria-labelledby="editor-tab-Review" hidden={tab !== "Review"}>
            {tab === "Review" && <CourseReview course={courseFields} format={format} assessments={currentAssessments}
              courseReviewed={!courseEdits && draft.publicationChecks.courseReviewed} canEdit={!editingDisabled}
              lessonRequirementsSet={courseEdits ? courseFields.lesson_confirmation === "student" : draft.publicationChecks.lessonRequirementsSet}
              selectedMedia={selectedMedia}
              prerequisites={[...prerequisites, ...unavailablePrerequisites.map((id) => ({ id, name: "Unavailable prerequisite" }))]}
              hasUnavailablePrerequisites={unavailablePrerequisites.length > 0}
              prerequisiteError={prerequisiteError}
              onPrerequisiteChange={(prerequisite_course_ids) => changeCourse({ prerequisite_course_ids })}
              onLessonRequirementChange={(id, value) => changeCourse({
                lessons: editedLessons.map((item) => item.id === id ? { ...item, required_for_completion: value } : item),
              })}
              onResolve={requestDestination} checklistOpen={companionOpen} onToggleChecklist={toggleCompanion} act={act} pending={pending} dirty={dirty} />}
          </div>
        </div>
      </GenerationWorkspace>
      <Dialog ref={detailsDialog} aria-labelledby="edit-course-details-heading" onClose={() => dialogOpener.current?.focus()}>
        {dialogDetails && <form className={formClasses.form} onSubmit={(event) => {
          event.preventDefault();
          changeCourse(dialogDetails);
          detailsDialog.current?.close();
        }}>
          <h2 id="edit-course-details-heading">Edit course details</h2>
          <CourseDetailsFields details={dialogDetails} choices={draft} titleError={errors?.["course.title"]}
            onChange={(change) => setDialogDetails({ ...dialogDetails, ...change })} />
          <DialogActions>
            <button type="submit" className={buttonClass} data-variant="primary">Apply changes</button>
            <button type="button" className={buttonClass} data-variant="secondary"
              onClick={() => detailsDialog.current?.close()}>Cancel</button>
          </DialogActions>
        </form>}
      </Dialog>
      <Dialog ref={deletionDialog} aria-labelledby="delete-assessment-heading" onClose={() => dialogOpener.current?.focus()}>
        <div className={formClasses.form}>
          <h2 id="delete-assessment-heading">Delete assessment draft “{assessmentTitle}”?</h2>
          <p className={dialogClasses.context}>The assessment and its questions will be removed when you save the course draft.</p>
          <DialogActions>
            <button id="cancel-assessment-deletion" type="button" className={buttonClass} data-variant="secondary"
              onClick={() => deletionDialog.current?.close()}>Cancel</button>
            <button type="button" className={buttonClass} data-variant="destructive" onClick={deleteAssessment}>Delete assessment draft</button>
          </DialogActions>
        </div>
      </Dialog>
      {previewLessonId && <CourseStudentPreview versionId={course.id} lessonId={previewLessonId} onBack={() => {
        focusAfterSwitch.current = "preview-as-student";
        setPreviewLessonId(undefined);
      }} />}
    </>
  );
}

function generationMessage(job: GenerationStatus, hasOlderEdits: boolean): string {
  const live = job.dispatch_mode === "live";
  if (job.state === "queued") return live ? "OpenAI draft generation queued." : "Mock draft generation queued.";
  if (job.state === "running") return live ? "Generating draft with OpenAI." : "Generating draft with the mock provider.";
  if (job.state === "succeeded") return hasOlderEdits
    ? "The generated draft was saved. Your unsaved edits still use an earlier draft revision."
    : live ? "The OpenAI draft was saved. Review the lessons and assessment separately."
      : "The generated draft was saved. Review the lessons and assessment separately.";
  switch (job.failure_code) {
    case "stale_draft": return "Generation stopped because the saved draft or source changed.";
    case "access_lost": return "Generation stopped because professor access or course availability changed.";
    case "dispatch_disabled": return live
      ? "Live drafts require an approved rehearsal case and an active spending budget." : "Draft generation is unavailable.";
    case "insufficient_funds": return "The remaining spending budget cannot cover this draft.";
    case "already_reserved": return "This draft request has an existing reservation. Check its outcome before requesting another attempt.";
    case "charge_unknown": return "The provider outcome is uncertain. An operator must review the reservation before another attempt.";
    case "timed_out":
    case "claim_expired": return `${live ? "OpenAI" : "Mock"} draft generation timed out. Review the source to try again.`;
    case "invalid_input":
    case "request_bounds": return "The source or topic catalogue could not be used for this request. Review the source before trying again.";
    case "incomplete_response": return `${live ? "OpenAI" : "The mock provider"} returned an incomplete or invalid draft. Your saved work was preserved.`;
    default: return `${live ? "OpenAI" : "Mock"} draft generation failed. Review the source to try again.`;
  }
}
