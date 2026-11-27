import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { Database } from "@/src/infrastructure/supabase/database.types";
import { startDiagnostic } from "../start-diagnostic";

const { readCurrentAccess } = vi.hoisted(() => ({ readCurrentAccess: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/src/features/accounts/access/queries/read-current-access.server", () => ({ readCurrentAccess }));

const versionId = "1442f365-b382-4f5e-a0c7-10e8c4eced7f";
const studentId = "cdb59251-12cd-4c1b-8fdb-9c297a131c9b";
const rpc = vi.fn();
const redirectSignal = new Error("Diagnostic start redirect");
const savedAttempt = {
  answer_revision: 0,
  assessment_version_id: versionId,
  attempt_number: 1,
  correct_count: null,
  course_version_id: null,
  enrollment_id: null,
  id: "e21280dd-1234-4567-8abc-123456789abc",
  passed: null,
  purpose: "diagnostic",
  question_count: null,
  resume_position: 0,
  started_at: "2026-11-22T00:00:00Z",
  student_id: studentId,
  submitted_at: null,
  updated_at: "2026-11-22T00:00:00Z",
} satisfies Database["public"]["Functions"]["start_assessment_attempt"]["Returns"];

function diagnosticForm(version: string): FormData {
  const form = new FormData();
  form.set("version_id", version);
  return form;
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.mocked(redirect).mockImplementation(() => { throw redirectSignal; });
  readCurrentAccess.mockResolvedValue({
    status: "granted",
    access: { client: { rpc }, userId: studentId, email: undefined, role: "student" },
  });
});

afterEach(() => { vi.restoreAllMocks(); });

describe("FR-DIAG-02 and FR-DIAG-03 diagnostic start", () => {
  test("redirects to the saved attempt for the selected diagnostic version", async () => {
    rpc.mockResolvedValue({ data: savedAttempt, error: null, count: null, status: 200, statusText: "OK" });

    await expect(startDiagnostic({ status: "idle" }, diagnosticForm(versionId))).rejects.toBe(redirectSignal);

    expect(rpc).toHaveBeenCalledExactlyOnceWith("start_assessment_attempt", { p_version_id: versionId });
    expect(revalidatePath).toHaveBeenCalledExactlyOnceWith("/student/diagnostic");
    expect(redirect).toHaveBeenCalledExactlyOnceWith("/student/attempts/e21280dd-1234-4567-8abc-123456789abc");
  });

  test("rejects an invalid diagnostic version before starting an attempt", async () => {
    const result = await startDiagnostic({ status: "idle" }, diagnosticForm("invalid"));

    expect(result).toMatchObject({ status: "error", code: "INVALID_INPUT", field_errors: { version_id: expect.any(String) } });
    expect(rpc).not.toHaveBeenCalled();
    expect(redirect).not.toHaveBeenCalled();
  });
});
