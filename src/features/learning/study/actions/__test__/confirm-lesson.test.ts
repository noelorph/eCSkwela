import { revalidatePath } from "next/cache";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { Database } from "@/src/infrastructure/supabase/database.types";
import { confirmLesson } from "../confirm-lesson";

const { readCurrentAccess } = vi.hoisted(() => ({ readCurrentAccess: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/src/features/accounts/access/queries/read-current-access.server", () => ({ readCurrentAccess }));

const courseId = "98a294c3-1168-43a5-b473-67171eac4151";
const enrollmentId = "a45453d6-7931-4bb9-9dcb-08a734785fee";
const lessonId = "1442f365-b382-4f5e-a0c7-10e8c4eced7f";
const studentId = "cdb59251-12cd-4c1b-8fdb-9c297a131c9b";
const rpc = vi.fn();
const savedConfirmation = {
  confirmed_at: "2026-11-22T00:00:00Z",
  course_version_id: "f373d247-0236-4577-b7e8-ccd969eae5e1",
  enrollment_id: enrollmentId,
  lesson_id: lessonId,
} satisfies Database["public"]["Functions"]["confirm_lesson"]["Returns"];

function completionForm(): FormData {
  const form = new FormData();
  form.set("course_id", courseId);
  form.set("enrollment_id", enrollmentId);
  form.set("lesson_id", lessonId);
  return form;
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  readCurrentAccess.mockResolvedValue({
    status: "granted",
    access: { client: { rpc }, userId: studentId, email: undefined, role: "student" },
  });
});

afterEach(() => { vi.restoreAllMocks(); });

describe("FR-LEARN-05 lesson confirmation", () => {
  test("refreshes student views after saving the selected lesson to its enrollment", async () => {
    rpc.mockResolvedValue({ data: savedConfirmation, error: null, count: null, status: 200, statusText: "OK" });

    const result = await confirmLesson({ status: "idle" }, completionForm());

    expect(result.status).toBe("success");
    expect(rpc).toHaveBeenCalledExactlyOnceWith("confirm_lesson", {
      p_enrollment_id: enrollmentId, p_lesson_id: lessonId,
    });
    expect(revalidatePath).toHaveBeenCalledWith("/student");
    expect(revalidatePath).toHaveBeenCalledWith("/(app)/student/courses/[courseId]", "page");
    expect(revalidatePath).toHaveBeenCalledWith("/(app)/student/courses/[courseId]/learn", "page");
    expect(revalidatePath).toHaveBeenCalledWith("/(app)/student/courses/[courseId]/progress", "page");
  });

  test.each(["course_id", "enrollment_id", "lesson_id"])("rejects an invalid %s before saving progress", async (field) => {
    const form = completionForm();
    form.set(field, "invalid");

    const result = await confirmLesson({ status: "idle" }, form);

    expect(result).toMatchObject({ status: "error", code: "INVALID_INPUT", field_errors: { [field]: expect.any(String) } });
    expect(rpc).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  test("denies a professor before saving student progress", async () => {
    readCurrentAccess.mockResolvedValue({
      status: "granted",
      access: { client: { rpc }, userId: studentId, email: undefined, role: "professor" },
    });

    const result = await confirmLesson({ status: "idle" }, completionForm());

    expect(result).toMatchObject({ status: "error", code: "PERMISSION_DENIED" });
    expect(rpc).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
