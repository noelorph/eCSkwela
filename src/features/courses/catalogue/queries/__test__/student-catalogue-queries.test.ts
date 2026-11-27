import { createClient } from "@supabase/supabase-js";
import { beforeEach, expect, test, vi } from "vitest";
import { readCourseAccess } from "@/src/features/accounts/access/queries/read-course-access.server";
import type { Database } from "@/src/infrastructure/supabase/database.types";
import { readStudentCourse } from "../get-student-course.server";
import { listStudentCourses } from "../list-student-courses.server";

vi.mock("server-only", () => ({}));
vi.mock("@/src/features/accounts/access/queries/read-course-access.server", () => ({ readCourseAccess: vi.fn() }));

const studentId = "946ac849-7c35-4459-b923-9819862f5d4e";
const courseId = "d891e849-9e5a-455d-886f-8529ce5a06f4";
const enrollmentId = "659e5317-da6b-4c25-9ffd-fc7f1d6a904b";
const current = {
  id: "0f18659a-4223-4620-846a-63f68ba06344",
  title: "Data Structures", version_number: 2, summary: null, format: "text",
};
const pinned = {
  id: "6a3afc35-0f8b-4471-adac-2c49ef358f97",
  title: "Foundations of Data Structures", version_number: 1, summary: null, format: "text",
};

function serveCatalogueReads(respond: (table: string, search: URLSearchParams) => Response) {
  const requests: URL[] = [];
  const client = createClient<Database>("https://courses.test", "test-key", {
    accessToken: async () => null,
    global: {
      fetch: async (input) => {
        const url = new URL(String(input));
        requests.push(url);
        return respond(url.pathname.replace("/rest/v1/", ""), url.searchParams);
      },
    },
  });
  vi.mocked(readCourseAccess).mockImplementation(async (role) => role === "student" ? { client, userId: studentId } : null);
  return requests;
}

beforeEach(() => vi.resetAllMocks());

test("FR-COURSE-06 the catalogue selects current published versions and scopes enrollment and bookmarks to the student", async () => {
  const requests = serveCatalogueReads((table) => {
    if (table !== "courses") throw new Error(`Unexpected catalogue table: ${table}`);
    return Response.json([
      { id: courseId, version: current, bookmarks: [], enrollments: [{ id: enrollmentId }] },
      { id: "e92427d9-2885-42a2-9bde-123ce24d26fd", version: null, bookmarks: [], enrollments: [] },
    ], { headers: { "content-range": "0-1/2" } });
  });

  await expect(listStudentCourses()).resolves.toEqual([{
    id: courseId, version_id: current.id, title: "Data Structures", summary: null,
    version_number: 2, saved: false, enrolled: true,
  }]);
  const { searchParams } = requests[0];
  expect(searchParams.get("availability")).toBe("eq.published");
  expect(searchParams.get("select")).toContain("version:course_versions!courses_current_version_fkey(");
  expect(searchParams.get("bookmarks.student_id")).toBe(`eq.${studentId}`);
  expect(searchParams.get("enrollments.student_id")).toBe(`eq.${studentId}`);
});

test.each([
  { state: "enrolled", enrolled: true, expected: pinned },
  { state: "unenrolled", enrolled: false, expected: current },
])("FR-LEARN-01 course details use the applicable version for an $state student", async ({ enrolled, expected }) => {
  const requests = serveCatalogueReads((table, search) => {
    switch (table) {
      case "courses":
        return Response.json([{ id: courseId, availability: "published", current_published_version_id: current.id }]);
      case "course_bookmarks":
        return Response.json([]);
      case "enrollments":
        return Response.json(enrolled ? [{
          id: enrollmentId, course_id: courseId, course_version_id: pinned.id, confirmations: [], attempts: [],
        }] : []);
      case "course_versions":
        return Response.json([current, pinned].filter(({ id }) => search.get("id") === `eq.${id}`));
      case "course_prerequisites":
        return Response.json([], { headers: { "content-range": "*/0" } });
      default:
        throw new Error(`Unexpected catalogue table: ${table}`);
    }
  });

  await expect(readStudentCourse(courseId)).resolves.toMatchObject({
    id: courseId, version_id: expected.id, title: expected.title, enrolled,
  });
  const versionRequest = requests.find(({ pathname }) => pathname.endsWith("/course_versions"));
  expect(versionRequest?.searchParams.get("published_at")).toBe("not.is.null");
  const prerequisiteRequest = requests.find(({ pathname }) => pathname.endsWith("/course_prerequisites"));
  expect(prerequisiteRequest?.searchParams.get("course_version_id")).toBe(`eq.${expected.id}`);
});
