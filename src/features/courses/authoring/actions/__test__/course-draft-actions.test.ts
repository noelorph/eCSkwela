import { statSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { readCurrentAccess } from "@/src/features/accounts/access/queries/read-current-access.server";
import type { Database } from "@/src/infrastructure/supabase/database.types";
import { createCourseDraft } from "../create-course-draft";
import { deleteCourseDraft } from "../delete-course-draft";
import { publishCourse } from "../publish-course";
import { reviewCourseDraft } from "../review-course-draft";
import { reviseCourse } from "../revise-course";
import { saveCourseDraft } from "../save-course-draft";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/src/features/accounts/access/queries/read-current-access.server", () => ({ readCurrentAccess: vi.fn() }));

const versionId = "464e4d29-2c2a-46b3-bc2c-c165f0947afa";
const courseId = "3d10fc69-40a8-4d85-8ca3-0deee53bd51f";
const professorId = "dadbfbcc-16c8-47c1-8a91-1ca5c3bcc82d";
const firstLessonId = "00c7327d-d638-440f-9574-a319cc6a608e";
const secondLessonId = "48e633c1-6687-43d0-942b-17cfb4f68db2";
const assessmentId = "ebc1548c-5ad8-4874-9f5a-fe9a4b6116d7";
const publishedVersionId = "61d7ffcc-52a0-47b5-9f48-81aac84a1eb0";
const requestKey = "4825f89c-85e7-4474-a915-85e55fd8c210";
const coursePage = ["/(app)/professor/courses/[versionId]", "page"];
const idle = { status: "idle" } as const;
const fetchDatabase = vi.fn<typeof fetch>();
const savedDraft = {
  completion_policy: null,
  course_id: courseId,
  created_at: "2026-11-24T00:00:00Z",
  draft_revision: 5,
  format: "text",
  id: versionId,
  published_at: null,
  published_by: null,
  reviewed_at: null,
  reviewed_by: null,
  reviewed_revision: null,
  summary: null,
  title: "Draft course",
  updated_at: "2026-11-24T01:00:00Z",
  version_number: 1,
} satisfies Database["public"]["Functions"]["save_course_draft"]["Returns"];

function versionForm(): FormData {
  const form = new FormData();
  form.set("version_id", versionId);
  form.set("draft_revision", "4");
  return form;
}

function expectWrite(rpc: string, args: object) {
  const [write] = fetchDatabase.mock.calls;
  expect(fetchDatabase).toHaveBeenCalledTimes(1);
  expect(new URL(String(write?.[0])).pathname).toBe(`/rest/v1/rpc/${rpc}`);
  expect(write?.[1]).toMatchObject({ method: "POST" });
  expect(JSON.parse(String(write?.[1]?.body))).toEqual(args);
}

beforeEach(() => {
  vi.resetAllMocks();
  const client = createClient<Database>("https://database.invalid", "test-key", {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: fetchDatabase },
  });
  vi.mocked(readCurrentAccess).mockResolvedValue({
    status: "granted",
    access: { client, userId: professorId, email: undefined, role: "professor" },
  });
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => { vi.restoreAllMocks(); });

test("FR-COURSE-01 omits fields absent from an incomplete draft save", async () => {
  fetchDatabase.mockResolvedValueOnce(Response.json([savedDraft]));
  const form = versionForm();
  form.set("title", "  Draft course  ");

  expect(await saveCourseDraft(idle, form)).toEqual({ status: "success", message: "Draft saved." });
  expectWrite("save_course_draft", {
    p_version_id: versionId, p_expected_revision: 4, p_changes: { title: "Draft course" },
  });
  expect(vi.mocked(revalidatePath).mock.calls).toEqual([["/professor"], coursePage]);
  const [coursePath] = coursePage;
  expect(statSync(join("src/app", coursePath, "page.tsx"), { throwIfNoEntry: false })?.isFile(), coursePath).toBe(true);
});

test("FR-COURSE-02 writes lesson positions in the submitted order", async () => {
  fetchDatabase.mockResolvedValueOnce(Response.json([savedDraft]));
  const form = versionForm();
  form.set("lessons", JSON.stringify([
    { id: secondLessonId, title: " Second ", body_markdown: "Text", required_for_completion: null },
    { id: firstLessonId, title: null, body_markdown: null, required_for_completion: true },
  ]));

  expect(await saveCourseDraft(idle, form)).toMatchObject({ status: "success" });
  expectWrite("save_course_draft", {
    p_version_id: versionId,
    p_expected_revision: 4,
    p_changes: {
      lessons: [
        { id: secondLessonId, title: "Second", body_markdown: "Text", required_for_completion: null, position: 1 },
        { id: firstLessonId, title: null, body_markdown: null, required_for_completion: true, position: 2 },
      ],
    },
  });
});

test.each([
  { change: "clears it", confirmation: "", policy: null },
  { change: "enables student confirmation", confirmation: "student", policy: { version: 1, lesson_confirmation: "student" } },
])("FR-COURSE-01 writes the completion policy when the professor $change", async ({ confirmation, policy }) => {
  fetchDatabase.mockResolvedValueOnce(Response.json([savedDraft]));
  const form = versionForm();
  form.set("lesson_confirmation", confirmation);

  expect(await saveCourseDraft(idle, form)).toMatchObject({ status: "success" });
  expectWrite("save_course_draft", {
    p_version_id: versionId, p_expected_revision: 4, p_changes: { completion_policy: policy },
  });
});

test("FR-COURSE-01 rejects duplicate lesson identifiers before writing", async () => {
  const form = versionForm();
  const lesson = { id: firstLessonId, title: null, body_markdown: null, required_for_completion: null };
  form.set("lessons", JSON.stringify([lesson, lesson]));

  expect(await saveCourseDraft(idle, form)).toMatchObject({
    status: "error", code: "INVALID_INPUT", field_errors: { lessons: expect.any(String) },
  });
  expect(fetchDatabase).not.toHaveBeenCalled();
  expect(revalidatePath).not.toHaveBeenCalled();
});

test("NFR-MAINT-03 asks the professor to reload a stale draft save", async () => {
  fetchDatabase.mockResolvedValueOnce(Response.json({
    code: "PT409", message: "The draft has changed", details: null, hint: null,
  }, { status: 409 }));

  expect(await saveCourseDraft(idle, versionForm())).toMatchObject({
    status: "error", code: "STALE_REVISION", message: expect.stringContaining("Reload the latest draft"),
  });
  expect(revalidatePath).not.toHaveBeenCalled();
});

test("NFR-MAINT-03 retries draft creation with the submitted request key after an unconfirmed response", async () => {
  fetchDatabase.mockResolvedValueOnce(Response.json([]));
  fetchDatabase.mockResolvedValueOnce(Response.json([savedDraft]));
  const form = new FormData();
  form.set("title", "  Draft course  ");
  form.set("format", "text");
  form.set("request_key", requestKey);
  const args = { p_title: "Draft course", p_format: "text", p_request_key: requestKey };

  expect(await createCourseDraft(form)).toMatchObject({ status: "error", code: "UNAVAILABLE" });
  expectWrite("create_course_draft", args);
  expect(revalidatePath).not.toHaveBeenCalled();
  fetchDatabase.mockClear();

  expect(await createCourseDraft(form)).toEqual({ status: "success", version_id: versionId });
  expectWrite("create_course_draft", args);
  expect(revalidatePath).toHaveBeenCalledExactlyOnceWith("/professor");
});

test("FR-COURSE-01 rejects a blank working title before creating a draft", async () => {
  fetchDatabase.mockResolvedValueOnce(Response.json([savedDraft]));
  const form = new FormData();
  form.set("title", "  ");
  form.set("format", "text");
  form.set("request_key", requestKey);

  expect(await createCourseDraft(form)).toMatchObject({
    status: "error", code: "INVALID_INPUT", field_errors: { title: expect.any(String) },
  });
  expect(fetchDatabase).not.toHaveBeenCalled();
});

test("FR-COURSE-07 opens the revision created against the submitted publication version", async () => {
  fetchDatabase.mockResolvedValueOnce(Response.json(savedDraft));
  const form = new FormData();
  form.set("course_id", courseId);
  form.set("published_version_id", publishedVersionId);

  await expect(reviseCourse(idle, form)).rejects.toMatchObject({
    digest: expect.stringContaining(`/professor/courses/${versionId}`),
  });
  expectWrite("revise_course", { p_course_id: courseId, p_expected_published_version_id: publishedVersionId });
  expect(revalidatePath).toHaveBeenCalledExactlyOnceWith("/professor");
});

test("FR-COURSE-06 reviews the exact submitted draft revision", async () => {
  fetchDatabase.mockResolvedValueOnce(Response.json([{
    ...savedDraft, draft_revision: 4, reviewed_at: "2026-11-24T01:00:00Z", reviewed_by: professorId, reviewed_revision: 4,
  }]));

  expect(await reviewCourseDraft(idle, versionForm())).toEqual({ status: "success", message: "Course review confirmed." });
  expectWrite("review_course_draft", { p_version_id: versionId, p_expected_revision: 4 });
  expect(vi.mocked(revalidatePath).mock.calls).toEqual([coursePage]);
});

test.each([
  {
    rpc: "delete_course_draft",
    action: deleteCourseDraft,
    response: versionId,
    paths: [["/professor"], coursePage],
  },
  {
    rpc: "publish_course",
    action: publishCourse,
    response: [{
      ...savedDraft,
      draft_revision: 4,
      published_at: "2026-11-24T01:00:00Z",
      published_by: professorId,
      reviewed_at: "2026-11-24T01:00:00Z",
      reviewed_by: professorId,
      reviewed_revision: 4,
    }],
    paths: [["/professor"], coursePage, ["/student/courses"]],
  },
])("FR-COURSE-01/06 guards $rpc with the submitted course and assessment revisions", async ({ rpc, action, response, paths }) => {
  fetchDatabase.mockResolvedValueOnce(Response.json(response));
  const form = versionForm();
  form.set("assessment_revisions", JSON.stringify({ [assessmentId]: 8 }));

  expect(await action(idle, form)).toMatchObject({ status: "success" });
  expectWrite(rpc, {
    p_version_id: versionId, p_expected_revision: 4, p_expected_assessment_revisions: { [assessmentId]: 8 },
  });
  expect(vi.mocked(revalidatePath).mock.calls).toEqual(paths);
});

test("FR-COURSE-06 rejects publication with an invalid assessment revision", async () => {
  const form = versionForm();
  form.set("assessment_revisions", JSON.stringify({ [assessmentId]: 0 }));

  expect(await publishCourse(idle, form)).toMatchObject({
    status: "error", code: "INVALID_INPUT", field_errors: { assessment_revisions: expect.any(String) },
  });
  expect(fetchDatabase).not.toHaveBeenCalled();
  expect(revalidatePath).not.toHaveBeenCalled();
});
