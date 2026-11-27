import { createClient } from "@supabase/supabase-js";
import { beforeEach, expect, test, vi } from "vitest";
import { readCurrentAccess } from "@/src/features/accounts/access/queries/read-current-access.server";
import type { Database } from "@/src/infrastructure/supabase/database.types";
import { readProfessorCourseProgress } from "../get-professor-course-progress.server";
import { readStudentCourseBadge } from "../get-student-course-badge.server";
import { readStudentCourseProgress } from "../get-student-course-progress.server";
import { listStudentBadges } from "../list-student-badges.server";

vi.mock("server-only", () => ({}));
vi.mock("@/src/features/accounts/access/queries/read-current-access.server", () => ({ readCurrentAccess: vi.fn() }));

const userId = "946ac849-7c35-4459-b923-9819862f5d4e";
const courseId = "d891e849-9e5a-455d-886f-8529ce5a06f4";
const versionId = "6a3afc35-0f8b-4471-adac-2c49ef358f97";
const enrollmentId = "659e5317-da6b-4c25-9ffd-fc7f1d6a904b";
const lessonId = "6911c3c0-7ab8-4e67-903a-68c65881070a";
const assessmentId = "8e35c40c-2c46-4539-8849-959c155ecd0f";
const badge = {
  completion_id: "b4980040-50b6-41f5-928f-9db86cece5f2",
  course_id: courseId, course_version_id: versionId, title: "Data Structures",
  completed_at: "2026-11-22T00:01:00+08:00",
};

function mockProgress(role: "student" | "professor", respond: (resource: string, request: URL) => Response) {
  const requests: URL[] = [];
  const client = createClient<Database>("https://courses.test", "test-key", {
    accessToken: async () => null,
    global: {
      fetch: async (input) => {
        const request = new URL(String(input));
        requests.push(request);
        return respond(request.pathname.replace("/rest/v1/", ""), request);
      },
    },
  });
  vi.mocked(readCurrentAccess).mockResolvedValue({ status: "granted", access: { role, client, userId, email: undefined } });
  return { client, requests };
}

beforeEach(() => vi.resetAllMocks());

test("FR-LEARN-06 projects only badge fields and scopes both reads to the student", async () => {
  const { client, requests } = mockProgress("student", (resource) => {
    if (resource !== "completion_badges") throw new Error(`Unexpected progress resource: ${resource}`);
    return Response.json([badge], { headers: { "content-range": "0-0/1" } });
  });

  await expect(listStudentBadges()).resolves.toEqual([badge]);
  await expect(readStudentCourseBadge(client, userId, courseId)).resolves.toEqual(badge);
  expect(requests.map(({ searchParams }) => searchParams.get("select"))).toEqual([
    "completion_id,course_id,course_version_id,title,completed_at",
    "completion_id,course_id,course_version_id,title,completed_at",
  ]);
  expect(requests.map(({ searchParams }) => searchParams.get("student_id"))).toEqual([`eq.${userId}`, `eq.${userId}`]);
  expect(requests[0].searchParams.get("order")).toBe("completed_at.desc,completion_id.asc");
  expect(requests[1].searchParams.get("course_id")).toBe(`eq.${courseId}`);
});

test("FR-LEARN-04 reads only the owning professor's course before counting its roster snapshot", async () => {
  const roster = [
    {
      enrollment_id: enrollmentId, full_name: "Ada Example", version_number: 1, status: "in_progress",
      confirmed_lessons: 1, required_lessons: 2, passed_assessments: 0, required_assessments: 1,
    },
    {
      enrollment_id: "a24002e7-c83b-4343-9f51-4fa8d7f94863", full_name: "Mara Example", version_number: 1, status: "completed",
      confirmed_lessons: 2, required_lessons: 2, passed_assessments: 1, required_assessments: 1,
    },
  ];
  const { requests } = mockProgress("professor", (resource) => {
    switch (resource) {
      case "courses":
        return Response.json([{ id: courseId, version: { id: versionId, title: "Data Structures" } }]);
      case "rpc/professor_course_roster_snapshot":
        return Response.json(roster);
      default:
        throw new Error(`Unexpected progress resource: ${resource}`);
    }
  });

  await expect(readProfessorCourseProgress(courseId)).resolves.toEqual({
    course: { id: courseId, version_id: versionId, title: "Data Structures" },
    counts: { enrolled: 2, inProgress: 1, completed: 1 }, roster,
  });
  expect(requests.map(({ pathname }) => pathname)).toEqual([
    "/rest/v1/courses",
    "/rest/v1/rpc/professor_course_roster_snapshot",
  ]);
  expect(requests[0].searchParams.get("id")).toBe(`eq.${courseId}`);
  expect(requests[0].searchParams.get("professor_id")).toBe(`eq.${userId}`);
});

test("FR-LEARN-04 stops without querying a roster when there is no owned course", async () => {
  const { requests } = mockProgress("professor", () => Response.json([]));

  await expect(readProfessorCourseProgress(courseId)).resolves.toBeNull();
  expect(requests.map(({ pathname }) => pathname)).toEqual(["/rest/v1/courses"]);
});

test.each(["unpublished", "archived"])("FR-LEARN-03 preserves pinned progress while a course is %s", async (availability) => {
  const attempt = {
    id: "5a44f964-0f68-4ab1-b092-995a4956ec83", attempt_number: 1, submitted_at: "2026-11-21T00:00:00Z",
    correct_count: 1, question_count: 1, passed: true,
  };
  const { requests } = mockProgress("student", (resource) => {
    switch (resource) {
      case "courses":
        return Response.json([{ id: courseId, availability, current_published_version_id: "fcada083-48ba-4ce6-a306-cbc541c1678c" }]);
      case "course_bookmarks":
        return Response.json([]);
      case "enrollments":
        return Response.json([{
          id: enrollmentId, course_id: courseId, course_version_id: versionId,
          confirmations: [{ lesson_id: lessonId }], attempts: [{ id: attempt.id }],
        }]);
      case "course_versions":
        return Response.json([{ id: versionId, version_number: 1, title: "Data Structures", summary: null, format: "text" }]);
      case "completion_badges":
        return Response.json([]);
      case "course_prerequisites":
        return Response.json([], { headers: { "content-range": "*/0" } });
      case "assessment_attempts":
        return Response.json([{
          ...attempt, assessment_version_id: assessmentId,
          enrollment: { course_id: courseId }, assessment: { title: "Arrays quiz" },
        }], { headers: { "content-range": "0-0/1" } });
      case "lessons":
        return Response.json([{ id: lessonId, title: "Arrays" }], { headers: { "content-range": "0-0/1" } });
      case "lesson_progress":
        return Response.json([{ lesson_id: lessonId }], { headers: { "content-range": "0-0/1" } });
      case "assessment_versions":
        return Response.json([{ id: assessmentId, title: "Arrays quiz" }], { headers: { "content-range": "0-0/1" } });
      default:
        throw new Error(`Unexpected progress resource: ${resource}`);
    }
  });
  const canRecheck = availability === "archived";

  await expect(readStudentCourseProgress(courseId)).resolves.toEqual({
    course: { id: courseId, version_id: versionId, title: "Data Structures", version_number: 1, availability },
    enrollment_id: enrollmentId, started: true, prerequisites: [], badge: null,
    results: [{ ...attempt, assessment_title: "Arrays quiz" }],
    lessons: canRecheck ? [{ id: lessonId, title: "Arrays", confirmed: true }] : [],
    assessments: canRecheck ? [{ id: assessmentId, title: "Arrays quiz", passed: true }] : [],
    canRecheckCompletion: canRecheck,
  });
  expect(requests.find(({ pathname }) => pathname.endsWith("/course_versions"))?.searchParams.get("id")).toBe(`eq.${versionId}`);
  for (const resource of ["lessons", "assessment_versions"]) {
    const requirement = requests.find(({ pathname }) => pathname.endsWith(`/${resource}`));
    if (canRecheck) {
      expect(requirement?.searchParams.get("course_version_id")).toBe(`eq.${versionId}`);
      expect(requirement?.searchParams.get("required_for_completion")).toBe("eq.true");
    } else {
      expect(requirement).toBeUndefined();
    }
  }
});
