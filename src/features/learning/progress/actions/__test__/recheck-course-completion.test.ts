import { createClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { readCurrentAccess } from "@/src/features/accounts/access/queries/read-current-access.server";
import type { Tables, Database } from "@/src/infrastructure/supabase/database.types";
import { recheckCourseCompletion } from "../recheck-course-completion";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/src/features/accounts/access/queries/read-current-access.server", () => ({ readCurrentAccess: vi.fn() }));

const completion = {
  id: "b4980040-50b6-41f5-928f-9db86cece5f2",
  enrollment_id: "659e5317-da6b-4c25-9ffd-fc7f1d6a904b",
  student_id: "946ac849-7c35-4459-b923-9819862f5d4e",
  course_id: "d891e849-9e5a-455d-886f-8529ce5a06f4",
  course_version_id: "6a3afc35-0f8b-4471-adac-2c49ef358f97",
  completed_at: "2026-11-22T00:01:00Z",
} satisfies Tables<"course_completions">;

function form(courseId = completion.course_id): FormData {
  const data = new FormData();
  data.set("course_id", courseId);
  data.set("enrollment_id", completion.enrollment_id);
  return data;
}

function mockCompletion(response: Response, role: "student" | "professor" = "student") {
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(response);
  const client = createClient<Database>("https://courses.test", "test-key", { accessToken: async () => null, global: { fetch } });
  vi.mocked(readCurrentAccess).mockResolvedValue({
    status: "granted", access: { role, client, userId: completion.student_id, email: undefined },
  });
  return fetch;
}


beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => vi.restoreAllMocks());

test.each([{ rows: completion }, { rows: [completion] }])("FR-LEARN-06 refreshes badge and progress views when completion is verified", async ({ rows }) => {
  const fetch = mockCompletion(Response.json(rows));

  await expect(recheckCourseCompletion({ status: "idle" }, form())).resolves.toEqual({
    status: "success", message: "Course completion verified.",
  });
  expect(fetch).toHaveBeenCalledExactlyOnceWith(
    "https://courses.test/rest/v1/rpc/verify_course_completion",
    expect.objectContaining({ method: "POST", body: JSON.stringify({ p_enrollment_id: completion.enrollment_id }) }),
  );
  expect(revalidatePath).toHaveBeenCalledWith("/student");
  expect(revalidatePath).toHaveBeenCalledWith("/(app)/student/courses/[courseId]", "page");
  expect(revalidatePath).toHaveBeenCalledWith("/(app)/student/courses/[courseId]/learn", "page");
  expect(revalidatePath).toHaveBeenCalledWith("/(app)/student/courses/[courseId]/progress", "page");
});

test("FR-LEARN-05 refreshes evidence without claiming completion when no verified record is returned", async () => {
  mockCompletion(Response.json([]));

  await expect(recheckCourseCompletion({ status: "idle" }, form())).resolves.toMatchObject({
    status: "error", code: "UNAVAILABLE", message: expect.stringContaining("Check your course requirements"),
  });
  expect(revalidatePath).toHaveBeenCalledWith("/student");
});

test("FR-LEARN-05 rejects a malformed course reference before verifying enrollment", async () => {
  const fetch = mockCompletion(Response.json(completion));

  await expect(recheckCourseCompletion({ status: "idle" }, form("invalid"))).resolves.toMatchObject({
    status: "error", code: "INVALID_INPUT", field_errors: { course_id: expect.any(String) },
  });
  expect(fetch).not.toHaveBeenCalled();
  expect(revalidatePath).not.toHaveBeenCalled();
});

test("NFR-SEC-01 refuses a professor's completion recheck before accessing the enrollment", async () => {
  const fetch = mockCompletion(Response.json(completion), "professor");

  await expect(recheckCourseCompletion({ status: "idle" }, form())).resolves.toMatchObject({
    status: "error", code: "PERMISSION_DENIED",
  });
  expect(fetch).not.toHaveBeenCalled();
  expect(revalidatePath).not.toHaveBeenCalled();
});
