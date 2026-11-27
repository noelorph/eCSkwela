import { createClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { readCurrentAccess } from "@/src/features/accounts/access/queries/read-current-access.server";
import type { Database } from "@/src/infrastructure/supabase/database.types";
import { enrollInCourse } from "../enroll-in-course";
import { setCourseBookmark } from "../set-course-bookmark";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/src/features/accounts/access/queries/read-current-access.server", () => ({ readCurrentAccess: vi.fn() }));

const courseId = "98a294c3-1168-43a5-b473-67171eac4151";
const versionId = "1442f365-b382-4f5e-a0c7-10e8c4eced7f";
const studentId = "cdb59251-12cd-4c1b-8fdb-9c297a131c9b";
const enrollment = {
  course_id: courseId,
  course_version_id: versionId,
  enrolled_at: "2026-11-22T00:00:00Z",
  id: "a45453d6-7931-4bb9-9dcb-08a734785fee",
  student_id: studentId,
} satisfies Database["public"]["Functions"]["enroll_in_course"]["Returns"];

const idle = { status: "idle" } as const;
const fetchDatabase = vi.fn<typeof fetch>();
const redirectSignal = new Error("Enrollment redirect");

function courseForm(fields: Record<string, string>): FormData {
  const form = new FormData();
  form.set("course_id", courseId);
  for (const [name, value] of Object.entries(fields)) form.set(name, value);
  return form;
}

function expectWrite(rpc: string, args: object) {
  expect(fetchDatabase).toHaveBeenCalledOnce();
  const [request] = fetchDatabase.mock.calls;
  expect(new URL(String(request?.[0])).pathname).toBe(`/rest/v1/rpc/${rpc}`);
  expect(request?.[1]?.method).toBe("POST");
  expect(JSON.parse(String(request?.[1]?.body))).toEqual(args);
}

beforeEach(() => {
  vi.resetAllMocks();
  const client = createClient<Database>("https://database.invalid", "test-key", {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: fetchDatabase },
  });
  vi.mocked(readCurrentAccess).mockResolvedValue({
    status: "granted",
    access: { client, userId: studentId, email: undefined, role: "student" },
  });
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.mocked(redirect).mockImplementation(() => { throw redirectSignal; });
});

afterEach(() => {
  vi.restoreAllMocks();
});

test.each([{ data: enrollment }, { data: [enrollment] }])("FR-LEARN-01 enrolls in the selected version and opens study after refreshing course views (%#)", async ({ data }) => {
  fetchDatabase.mockResolvedValueOnce(Response.json(data));

  await expect(enrollInCourse(idle, courseForm({ version_id: versionId }))).rejects.toBe(redirectSignal);

  expectWrite("enroll_in_course", { p_course_id: courseId, p_expected_version_id: versionId });
  expect(revalidatePath).toHaveBeenCalledWith("/student");
  expect(revalidatePath).toHaveBeenCalledWith("/student/courses");
  expect(revalidatePath).toHaveBeenCalledWith("/(app)/student/courses/[courseId]", "page");
  expect(revalidatePath).toHaveBeenCalledBefore(vi.mocked(redirect));
  expect(redirect).toHaveBeenCalledExactlyOnceWith(`/student/courses/${courseId}/learn`);
});

test("FR-LEARN-01 returns the reload guidance for a stale version", async () => {
  fetchDatabase.mockResolvedValueOnce(Response.json({
    code: "PT409", message: "Published course version has changed", details: null, hint: null,
  }, { status: 409 }));

  expect(await enrollInCourse(idle, courseForm({ version_id: versionId }))).toMatchObject({
    status: "error", code: "STALE_REVISION", message: "This course has changed. Reload the current version and try again.",
  });
  expect(revalidatePath).not.toHaveBeenCalled();
  expect(redirect).not.toHaveBeenCalled();
});

test("FR-LEARN-01 returns an error when the saved enrollment cannot be confirmed", async () => {
  fetchDatabase.mockResolvedValueOnce(Response.json([{ ...enrollment, course_id: "invalid" }]));

  expect(await enrollInCourse(idle, courseForm({ version_id: versionId }))).toMatchObject({
    status: "error", code: "UNAVAILABLE", message: "Enrollment could not be confirmed. Reload to check your course.",
  });
  expect(revalidatePath).not.toHaveBeenCalled();
  expect(redirect).not.toHaveBeenCalled();
});

test.each([
  { value: "true", saved: true, message: "Course saved." },
  { value: "false", saved: false, message: "Course removed from saved courses." },
])("FR-LEARN-02 writes bookmark state $value independently of enrollment", async ({ value, saved, message }) => {
  fetchDatabase.mockResolvedValueOnce(Response.json(saved));

  expect(await setCourseBookmark(idle, courseForm({ saved: value }))).toEqual({ status: "success", message });

  expectWrite("set_course_bookmark", { p_course_id: courseId, p_saved: saved });
  expect(revalidatePath).toHaveBeenCalledWith("/student");
  expect(revalidatePath).toHaveBeenCalledWith("/student/courses");
  expect(revalidatePath).toHaveBeenCalledWith("/(app)/student/courses/[courseId]", "page");
  expect(redirect).not.toHaveBeenCalled();
});

test("FR-LEARN-02 rejects a bookmark value other than true or false before writing", async () => {
  expect(await setCourseBookmark(idle, courseForm({ saved: "yes" }))).toMatchObject({
    status: "error", code: "INVALID_INPUT", field_errors: { saved: expect.any(String) },
  });
  expect(fetchDatabase).not.toHaveBeenCalled();
  expect(revalidatePath).not.toHaveBeenCalled();
});

test("FR-ROLE-03 refuses bookmark writes when access is denied", async () => {
  vi.mocked(readCurrentAccess).mockResolvedValueOnce({ status: "denied" });

  expect(await setCourseBookmark(idle, courseForm({ saved: "false" }))).toMatchObject({
    status: "error", code: "AUTHENTICATION_REQUIRED",
  });
  expect(fetchDatabase).not.toHaveBeenCalled();
  expect(revalidatePath).not.toHaveBeenCalled();
});
