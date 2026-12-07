import { createClient } from "@supabase/supabase-js";
import { beforeEach, expect, test, vi } from "vitest";
import { readCurrentAccess } from "@/src/features/accounts/access/queries/read-current-access.server";
import type { Database } from "@/src/infrastructure/supabase/database.types";
import * as workspaceAction from "../save-course-workspace";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/src/features/accounts/access/queries/read-current-access.server", () => ({ readCurrentAccess: vi.fn() }));

const versionId = "464e4d29-2c2a-46b3-bc2c-c165f0947afa";
const lessonId = "00c7327d-d638-440f-9574-a319cc6a608e";
const assessmentId = "ebc1548c-5ad8-4874-9f5a-fe9a4b6116d7";
const requestKey = "4825f89c-85e7-4474-a915-85e55fd8c210";
const fetchDatabase = vi.fn<typeof fetch>();
const saved = {
  version_id: versionId, draft_revision: 2,
  assessment_revisions: { [assessmentId]: 2 },
  assessment_ids: {},
};

const workspace = {
  professor_id: versionId,
  request_key: requestKey,
  version_id: null,
  draft_revision: null,
  format: "text" as const,
  course: {
    title: "  Draft title  ", summary: "", lesson_confirmation: "" as const,
    prerequisite_course_ids: [], topic_ids: [], specialisation_ids: [],
    lessons: [{ id: lessonId, title: "  Lesson one  ", body_markdown: "Notes", required_for_completion: null }],
  },
  assessment_revisions: {},
  assessments: [{
    id: assessmentId, title: "Quiz", questions: [],
    passing_percentage: "99.9999999999999999", attempt_limit: "3", feedback: "immediate", assessment_required: "true",
  }],
  deleted_assessment_ids: [],
};

beforeEach(() => {
  vi.resetAllMocks();
  const client = createClient<Database>("https://database.invalid", "test-key", {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: fetchDatabase },
  });
  vi.mocked(readCurrentAccess).mockResolvedValue({
    status: "granted",
    access: { client, userId: versionId, email: undefined, role: "professor" },
  });
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

test("sends one atomic request with the exact assessment passing threshold", async () => {
  expect(workspaceAction.saveCourseWorkspace).toBeTypeOf("function");
  fetchDatabase.mockResolvedValueOnce(Response.json(saved));
  expect(await workspaceAction.saveCourseWorkspace(workspace)).toEqual({ status: "success", message: "Draft saved.", ...saved });
  expect(fetchDatabase).toHaveBeenCalledTimes(1);

  const [[url, request]] = fetchDatabase.mock.calls;
  expect(new URL(String(url)).pathname).toBe("/rest/v1/rpc/save_course_workspace");
  const body = String(request?.body);
  expect(body).toContain('"passing_percentage":99.9999999999999999');
  expect(JSON.parse(body)).toMatchObject({
    p_request_key: requestKey,
    p_workspace: {
      version_id: null, draft_revision: null, format: "text",
      course: {
        title: "Draft title", summary: "", completion_policy: null,
        lessons: [{ id: lessonId, title: "Lesson one", position: 1 }],
      },
      assessment_revisions: {},
      assessments: [{ id: assessmentId, changes: {
        title: "Quiz", questions: [], required_for_completion: true,
        policy: { version: 1, attempt_limit: 3, feedback: "immediate" },
      } }],
    },
  });
});

test("rejects invalid first-save input without a database write", async () => {
  expect(await workspaceAction.saveCourseWorkspace({
    ...workspace, course: { ...workspace.course, title: "   " },
  })).toMatchObject({ status: "error", code: "INVALID_INPUT" });
  expect(fetchDatabase).not.toHaveBeenCalled();
});

test("reports a malformed receipt as an uncertain save that can be retried", async () => {
  fetchDatabase.mockResolvedValueOnce(Response.json({ version_id: versionId, draft_revision: 2 }));
  expect(await workspaceAction.saveCourseWorkspace(workspace)).toMatchObject({
    status: "error", code: "UNAVAILABLE", message: expect.stringMatching(/retry/i),
  });
});

test("rejects a workspace beyond the UTF-8 save limit without writing", async () => {
  const large = { ...workspace, course: { ...workspace.course, summary: "é".repeat(1_900_000) } };

  expect(await workspaceAction.saveCourseWorkspace(large)).toMatchObject({
    status: "error", code: "INVALID_INPUT", message: expect.stringMatching(/too large/i),
  });
  expect(fetchDatabase).not.toHaveBeenCalled();
});

test("identifies the invalid policy field on the assessment that owns it", async () => {
  const invalid = {
    ...workspace, assessments: [{ ...workspace.assessments[0], attempt_limit: "0" }],
  };

  expect(await workspaceAction.saveCourseWorkspace(invalid)).toMatchObject({
    status: "error", code: "INVALID_INPUT",
    field_errors: { [`assessments.${assessmentId}.attempt_limit`]: expect.any(String) },
  });
  expect(fetchDatabase).not.toHaveBeenCalled();
});

test("keeps an unsaved first draft from being created under a switched professor account", async () => {
  expect(await workspaceAction.saveCourseWorkspace({
    ...workspace, professor_id: lessonId,
  })).toMatchObject({ status: "error", code: "PERMISSION_DENIED" });
  expect(fetchDatabase).not.toHaveBeenCalled();
});
