import { statSync } from "node:fs";
import { join } from "node:path";
import { revalidatePath } from "next/cache";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { Database } from "@/src/infrastructure/supabase/database.types";
import { submitAssessment } from "../submit-attempt";

const { readCurrentAccess } = vi.hoisted(() => ({ readCurrentAccess: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/src/features/accounts/access/queries/read-current-access.server", () => ({ readCurrentAccess }));

const attemptId = "e21280dd-1234-4567-8abc-123456789abc";
const studentId = "cdb59251-12cd-4c1b-8fdb-9c297a131c9b";
const rpc = vi.fn();
const submittedAttempt = {
  answer_revision: 5,
  assessment_version_id: "1442f365-b382-4f5e-a0c7-10e8c4eced7f",
  attempt_number: 1,
  correct_count: 4,
  course_version_id: null,
  enrollment_id: null,
  id: attemptId,
  passed: null,
  purpose: "diagnostic",
  question_count: 5,
  resume_position: 0,
  started_at: "2026-11-22T00:00:00Z",
  student_id: studentId,
  submitted_at: "2026-11-22T00:01:00Z",
  updated_at: "2026-11-22T00:01:00Z",
} satisfies Database["public"]["Functions"]["finalize_assessment_attempt"]["Returns"];

function mockAccess(role: "student" | "professor") {
  readCurrentAccess.mockResolvedValue({
    status: "granted",
    access: { client: { rpc }, userId: studentId, email: undefined, role },
  });
}

function submissionForm(answerRevision: string, id = attemptId): FormData {
  const form = new FormData();
  form.set("attempt_id", id);
  form.set("answer_revision", answerRevision);
  return form;
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  mockAccess("student");
});

afterEach(() => { vi.restoreAllMocks(); });

describe("FR-ASSESS-01 assessment submission", () => {
  test.each([
    { revision: 0, singleton: false },
    { revision: 2_147_483_647, singleton: true },
  ])("finalises the reviewed revision $revision and refreshes dependent student pages", async ({ revision, singleton }) => {
    const row = { ...submittedAttempt, answer_revision: revision };
    rpc.mockResolvedValue({
      data: singleton ? [row] : row, error: null, count: null, status: 200, statusText: "OK",
    });
    const form = submissionForm(String(revision), "2148c0d6-e600-4ea2-b30d-fe25455f39a7");
    form.append("attempt_id", attemptId);

    const result = await submitAssessment({ status: "idle" }, form);

    expect(result).toEqual({ status: "success", message: "Assessment submitted." });
    expect(rpc).toHaveBeenCalledExactlyOnceWith("finalize_assessment_attempt", {
      p_attempt_id: attemptId,
      p_expected_answer_revision: revision,
    });
    const revalidations = vi.mocked(revalidatePath).mock.calls;
    expect(revalidations).toEqual([
      ["/student"],
      ["/student/diagnostic"],
      [`/student/attempts/${attemptId}`],
      ["/(app)/student/courses/[courseId]", "page"],
      ["/(app)/student/courses/[courseId]/learn", "page"],
      ["/(app)/student/courses/[courseId]/progress", "page"],
    ]);
    // Dynamic revalidation patterns follow the App Router file tree, including route groups.
    const missingPages = revalidations
      .filter(([path, type]) => type === "page"
        && !statSync(join("src/app", path, "page.tsx"), { throwIfNoEntry: false })?.isFile())
      .map(([path]) => path);
    expect(missingPages).toEqual([]);
  });

  test("refreshes the submitted attempt when the successful response does not include an ID", async () => {
    rpc.mockResolvedValue({ data: {}, error: null, count: null, status: 200, statusText: "OK" });

    const result = await submitAssessment({ status: "idle" }, submissionForm("5"));

    expect(result).toEqual({ status: "success", message: "Assessment submitted." });
    expect(revalidatePath).toHaveBeenNthCalledWith(3, `/student/attempts/${attemptId}`);
  });

  test("asks the student to reload a stale revision before submitting again", async () => {
    rpc.mockResolvedValue({
      data: null, error: { code: "PT409", message: "The saved answers have changed", details: null, hint: null },
      count: null, status: 409, statusText: "Conflict",
    });

    const result = await submitAssessment({ status: "idle" }, submissionForm("4"));

    expect(result).toMatchObject({
      status: "error", code: "STALE_REVISION", message: expect.stringMatching(/Reload the attempt and review them/),
      request_id: expect.any(String),
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  test.each([
    { revision: "01", id: attemptId, field: "answer_revision" },
    { revision: "-1", id: attemptId, field: "answer_revision" },
    { revision: "2147483648", id: attemptId, field: "answer_revision" },
    { revision: "5", id: "invalid", field: "attempt_id" },
  ])("rejects invalid form data ($revision, $field) without finalising", async ({ revision, id, field }) => {
    const result = await submitAssessment({ status: "idle" }, submissionForm(revision, id));

    expect(result).toMatchObject({ status: "error", code: "INVALID_INPUT", field_errors: { [field]: expect.any(String) } });
    expect(rpc).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  test("NFR-SEC-01 refuses a professor's submission before accessing the attempt", async () => {
    mockAccess("professor");

    const result = await submitAssessment({ status: "idle" }, submissionForm("5"));

    expect(result).toMatchObject({ status: "error", code: "PERMISSION_DENIED" });
    expect(rpc).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
