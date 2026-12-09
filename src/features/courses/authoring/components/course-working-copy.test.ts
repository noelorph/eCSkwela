import { expect, test, vi } from "vitest";
import { courseWorkspaceSaveRequest, firstSaveReceipt, keepPendingSave, markWorkingCopyEntry, parseWorkingCopy, readWorkingCopy, revisionContextMatches, revisionPatch, workingCopyKey, writeWorkingCopy, type WorkingCopy } from "./course-working-copy";

import type { RevisionProposal } from "../generation/revision-contract";

const id = "00000000-0000-4000-8000-000000000001";

test("FR-COURSE-01 restores pending fields and the exact save request for one professor and draft", () => {
  const course = {
    title: "  Working title  ", summary: "", lessons: [],
    topic_ids: [], specialisation_ids: [], prerequisite_course_ids: [], lesson_confirmation: "",
  };
  const payload = {
    request_key: id, professor_id: id, format: "text", version_id: null, draft_revision: null, course,
    assessments: [], assessment_revisions: {}, deleted_assessment_ids: [],
  };
  const { request_key, professor_id, ...working } = payload;
  const raw = JSON.stringify({ ...working, files: {}, pending: { requestKey: request_key, includePrerequisites: true } });
  const copy = parseWorkingCopy(raw);
  expect(copy && "format" in copy && courseWorkspaceSaveRequest(copy, professor_id)).toEqual(payload);
  expect(workingCopyKey(id, "draft-a")).not.toBe(workingCopyKey(id, "draft-b"));
  expect(workingCopyKey("professor-a", id)).not.toBe(workingCopyKey("professor-b", id));
  expect(parseWorkingCopy(JSON.stringify({ ...payload, pending: { requestKey: "invalid", includePrerequisites: true } }))).toBeNull();
  expect(parseWorkingCopy("{")).toBeNull();
});

test("FR-COURSE-02 restores a file name and upload receipt independently of file bytes", () => {
  const raw = JSON.stringify({
    format: "video", version_id: id, draft_revision: 2, course: null,
    assessments: [], assessment_revisions: {}, deleted_assessment_ids: [],
    files: { [id]: { video: { name: "lesson.mp4" }, caption: { name: "lesson.vtt", uploadedId: id } } },
  });
  const copy = parseWorkingCopy(raw);
  expect(copy && "files" in copy && copy.files[id]).toEqual({
    video: { name: "lesson.mp4" }, caption: { name: "lesson.vtt", uploadedId: id },
  });
});

test.each(["AUTHENTICATION_REQUIRED", "PERMISSION_DENIED"] as const)(
  "NFR-MAINT-03 keeps an uncertain save request when a retry returns %s",
  (code) => {
    expect(keepPendingSave(code, true)).toBe(true);
    expect(keepPendingSave(code, false)).toBe(false);
  },
);

test("NFR-MAINT-03 reuses unconfirmed requests and unlocks definitively rejected edits", () => {
  expect(keepPendingSave("UNAVAILABLE", false)).toBe(true);
  expect(keepPendingSave("INVALID_INPUT", true)).toBe(false);
  expect(keepPendingSave("STALE_REVISION", true)).toBe(false);
});

test("NFR-MAINT-03 can restore a two-megabyte draft without storing the pending content twice", () => {
  const body_markdown = "x".repeat(2_000_000);
  const copy = {
    format: "text", version_id: id, draft_revision: 2,
    course: {
      title: "Writing", summary: "", lessons: [{ id, title: "First lesson", body_markdown, required_for_completion: null }],
      topic_ids: [], specialisation_ids: [], prerequisite_course_ids: [id], lesson_confirmation: "",
    },
    assessment_revisions: {}, assessments: [], deleted_assessment_ids: [], files: {},
    pending: { requestKey: id, includePrerequisites: false },
  };
  const raw = JSON.stringify(copy);
  expect(raw.length).toBeLessThan(2_010_000);
  const restored = parseWorkingCopy(raw);
  const request = restored && "format" in restored && courseWorkspaceSaveRequest(restored, id);
  expect(request && request.request_key).toBe(id);
  expect(request && request.course?.lessons[0]?.body_markdown?.length).toBe(2_000_000);
  expect(request && request.course).not.toHaveProperty("prerequisite_course_ids");
  expect(parseWorkingCopy(JSON.stringify({ savedVersionId: id }))).toEqual({ savedVersionId: id });
});

test("FR-COURSE-01 restores an opener-created draft after refresh in its editor and isolates an independent tab", async () => {
  const key = workingCopyKey(id, id);
  const storage = new Map<string, string>();
  const fakeWindow = {
    opener: {},
    sessionStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, text: string) => storage.set(key, text),
    },
    history: {
      state: {},
      replaceState(state: object) { this.state = state; },
    },
  };
  vi.stubGlobal("window", fakeWindow);
  try {
    const working: WorkingCopy = {
      format: "text", version_id: null, draft_revision: null, assessments: [], assessment_revisions: {},
      deleted_assessment_ids: [], files: {},
      course: {
        title: "Testing", summary: "", lessons: [], lesson_confirmation: "",
        topic_ids: [], specialisation_ids: [], prerequisite_course_ids: [],
      },
    };
    expect(writeWorkingCopy(key, working)).toBe(true);

    fakeWindow.history.state = {};
    expect(readWorkingCopy(key)).toEqual(working);
    markWorkingCopyEntry(key);

    vi.resetModules();
    const reloaded = await import("./course-working-copy");
    expect(reloaded.readWorkingCopy(key)).toEqual(working);
    fakeWindow.history.state = {};
    vi.resetModules();
    const independent = await import("./course-working-copy");
    expect(independent.readWorkingCopy(key)).toBeNull();
  } finally {
    vi.unstubAllGlobals();
  }
});

test("FR-COURSE-01 remembers the active view in a first-save receipt and resolves the stored assessment ID", () => {
  const storedAssessment = "00000000-0000-4000-8000-000000000002";
  const selection = { tab: "Assessments", assessmentId: id, lessonId: id, questionId: id } as const;
  const receipt = firstSaveReceipt({ version_id: id, assessment_ids: { [id]: storedAssessment } }, selection);
  expect(parseWorkingCopy(JSON.stringify(receipt))).toEqual({
    savedVersionId: id,
    location: { ...selection, assessmentId: storedAssessment },
  });
});

test("FR-COURSE-04 restores the extraction tab after the first draft save", () => {
  expect(parseWorkingCopy(JSON.stringify({
    savedVersionId: id, location: { tab: "Upload and extract text" },
  }))).toEqual({ savedVersionId: id, location: { tab: "Upload and extract text" } });
});

test("FR-COURSE-05 keeps the original revision on full-list edits after a generated draft is saved", () => {
  const working: WorkingCopy = {
    format: "text", version_id: id, draft_revision: 2, assessments: [], assessment_revisions: {},
    deleted_assessment_ids: [], files: {}, pending: { requestKey: id, includePrerequisites: true },
    course: {
      title: "Pending title", summary: "", lessons: [{
        id, title: "Pending lesson", body_markdown: "The professor's local edit.", required_for_completion: null,
      }],
      lesson_confirmation: "", topic_ids: [], specialisation_ids: [], prerequisite_course_ids: [],
    },
  };
  const restored = parseWorkingCopy(JSON.stringify(working));
  expect(restored && "format" in restored && courseWorkspaceSaveRequest(restored, id))
    .toMatchObject({ draft_revision: 2, course: { lessons: [{ title: "Pending lesson" }] } });
});

test("FR-COURSE-05 refreshes a changed dependency and patches only the compared fields", () => {
  const before = {
    prompt: "Which rule applies?",
    options: [{ id, text: "Either scholarship qualifies." }],
    correct_option_id: id,
    explanation: "The student also needs both other requirements.",
  };
  const proposal: RevisionProposal = {
    id, target: { kind: "question", assessmentId: id, questionId: id }, status: "pending",
    before, after: { ...before, explanation: "Both other requirements still apply." },
    changedFields: ["explanation"], dependsOn: ["explanation", "correct_option_id", "options"],
    draftRevision: 3, assessmentRevision: 4, references: [],
  };
  expect(revisionContextMatches({ ...before, prompt: "Manual prompt revision" }, proposal)).toBe(true);
  expect(revisionContextMatches({ ...before, explanation: "New local explanation" }, proposal)).toBe(false);
  expect(revisionContextMatches({ ...before, options: [{ id, text: "Manual answer" }] }, proposal)).toBe(false);
  expect(revisionPatch(proposal)).toEqual({ explanation: "Both other requirements still apply." });
});

test("FR-COURSE-05 restores applied association and the unchanged receipt retry payload", () => {
  const copy: WorkingCopy = {
    format: "text", version_id: id, draft_revision: 3, course: null, assessments: [],
    assessment_revisions: { [id]: 4 }, deleted_assessment_ids: [], files: {},
    applied_proposal_ids: [id], pending: { requestKey: id, includePrerequisites: false },
  };
  const restored = parseWorkingCopy(JSON.stringify(copy));
  expect(restored).toEqual(copy);
  expect(restored && "pending" in restored && courseWorkspaceSaveRequest(restored, id)).toMatchObject({
    request_key: id, draft_revision: 3, assessment_revisions: { [id]: 4 }, applied_proposal_ids: [id],
  });
});
