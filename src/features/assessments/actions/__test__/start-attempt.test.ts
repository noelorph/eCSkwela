import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { Database } from "@/src/infrastructure/supabase/database.types";
import { startAssessment } from "../start-attempt";

const { readCurrentAccess } = vi.hoisted(() => ({ readCurrentAccess: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/src/features/accounts/access/queries/read-current-access.server", () => ({ readCurrentAccess }));

const courseId = "98a294c3-1168-43a5-b473-67171eac4151";
const enrollmentId = "a45453d6-7931-4bb9-9dcb-08a734785fee";
const versionId = "1442f365-b382-4f5e-a0c7-10e8c4eced7f";
const studentId = "cdb59251-12cd-4c1b-8fdb-9c297a131c9b";
const rpc = vi.fn();
const redirectSignal = new Error("Assessment start redirect");
const savedAttempt = {
  answer_revision: 0,
  assessment_version_id: versionId,
  attempt_number: 1,
  correct_count: null,
  course_version_id: "f373d247-0236-4577-b7e8-ccd969eae5e1",
  enrollment_id: enrollmentId,
  id: "e21280dd-1234-4567-8abc-123456789abc",
  passed: null,
  purpose: "course",
  question_count: null,
  resume_position: 0,
  started_at: "2026-11-22T00:00:00Z",
  student_id: studentId,
  submitted_at: null,
  updated_at: "2026-11-22T00:00:00Z",
} satisfies Database["public"]["Functions"]["start_assessment_attempt"]["Returns"];

function assessmentForm(): FormData {
  const form = new FormData();
  form.set("course_id", courseId);
  form.set("enrollment_id", enrollmentId);
  form.set("version_id", versionId);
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

describe("FR-ASSESS-04 course assessment start", () => {
  test("redirects to the attempt saved for the selected enrollment and assessment version", async () => {
    rpc.mockResolvedValue({ data: savedAttempt, error: null, count: null, status: 200, statusText: "OK" });

    await expect(startAssessment({ status: "idle" }, assessmentForm())).rejects.toBe(redirectSignal);

    expect(rpc).toHaveBeenCalledExactlyOnceWith("start_assessment_attempt", {
      p_enrollment_id: enrollmentId,
      p_version_id: versionId,
    });
    expect(revalidatePath).toHaveBeenCalledExactlyOnceWith("/(account)/student/courses/[courseId]/learn", "page");
    expect(redirect).toHaveBeenCalledExactlyOnceWith("/student/attempts/e21280dd-1234-4567-8abc-123456789abc");
  });

  test("asks the student to reload when the response has no verifiable attempt ID", async () => {
    rpc.mockResolvedValue({
      data: { ...savedAttempt, id: "unverified" }, error: null, count: null, status: 200, statusText: "OK",
    });

    const result = await startAssessment({ status: "idle" }, assessmentForm());

    expect(result).toMatchObject({
      status: "error", code: "UNAVAILABLE", message: "Assessment start could not be confirmed. Reload your course to resume.",
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  test("returns attempt guidance when the published attempt limit is reached", async () => {
    rpc.mockResolvedValue({
      data: null,
      error: { code: "55000", message: "The assessment attempt limit has been reached", details: null, hint: null },
      count: null, status: 400, statusText: "Bad Request",
    });

    const result = await startAssessment({ status: "idle" }, assessmentForm());

    expect(result).toMatchObject({
      status: "error", code: "INVALID_INPUT",
      message: "The assessment could not be started. Check the remaining attempts on your course.",
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  test.each(["course_id", "enrollment_id", "version_id"])("rejects an invalid %s before starting an attempt", async (field) => {
    const form = assessmentForm();
    form.set(field, "invalid");

    const result = await startAssessment({ status: "idle" }, form);

    expect(result).toMatchObject({ status: "error", code: "INVALID_INPUT", field_errors: { [field]: expect.any(String) } });
    expect(rpc).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
