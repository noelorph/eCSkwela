import { createClient } from "@supabase/supabase-js";
import { beforeEach, expect, test, vi } from "vitest";
import { readCourseAccess } from "@/src/features/accounts/access/queries/read-course-access.server";
import type { Database } from "@/src/infrastructure/supabase/database.types";
import { readCourseDraft, readCourseDraftChoices } from "../get-course-draft.server";
import { listProfessorCourses } from "../list-professor-courses.server";
import { readCoursePreview } from "../../actions/read-course-preview";

vi.mock("server-only", () => ({}));
vi.mock("@/src/features/accounts/access/queries/read-course-access.server", () => ({ readCourseAccess: vi.fn() }));

const professorId = "946ac849-7c35-4459-b923-9819862f5d4e";
const versionId = "0f18659a-4223-4620-846a-63f68ba06344";
const publishedId = "6a3afc35-0f8b-4471-adac-2c49ef358f97";
const courseId = "d891e849-9e5a-455d-886f-8529ce5a06f4";
const lessonId = "c5d0a97f-37f5-4ec3-a7a2-67bd43177eff";
const sourceId = "6e82040e-60c9-41e6-8294-7470399d6f1c";
const timestamp = "2026-11-18T11:00:00+00:00";
const draft = {
  id: versionId, course_id: courseId, title: "Data structures", summary: null,
  version_number: 2, draft_revision: 4, published_at: null,
};

function serveCourseReads(respond: (resource: string, search: URLSearchParams) => Response) {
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
  vi.mocked(readCourseAccess).mockImplementation(async (role) => role === "professor" ? { client, userId: professorId } : null);
  return requests;
}

function rows(data: unknown[], range = data.length ? `0-${data.length - 1}/${data.length}` : "*/0") {
  return Response.json(data, { headers: { "content-range": range } });
}

beforeEach(() => vi.resetAllMocks());

test("FR-COURSE-01 previews saved text lessons in order from the professor's own draft", async () => {
  const requests = serveCourseReads((resource) => {
    if (resource === "course_versions") return Response.json([{
      title: "Data structures", format: "text", published_at: null, owner_course: { professor_id: professorId },
    }]);
    if (resource === "lessons") return rows([
      { id: lessonId, title: "Stacks", body_markdown: "A stack is LIFO.", required_for_completion: true },
      { id: sourceId, title: "Queues", body_markdown: "A queue is FIFO.", required_for_completion: false },
    ]);
    throw new Error(`Unexpected course resource: ${resource}`);
  });

  await expect(readCoursePreview(versionId)).resolves.toEqual({ status: "success", title: "Data structures", lessons: [
    { id: lessonId, title: "Stacks", body_markdown: "A stack is LIFO.", required_for_completion: true },
    { id: sourceId, title: "Queues", body_markdown: "A queue is FIFO.", required_for_completion: false },
  ] });
  expect(requests[0].searchParams.get("id")).toBe(`eq.${versionId}`);
  expect(requests[1].searchParams.get("course_version_id")).toBe(`eq.${versionId}`);
  expect(requests[1].searchParams.get("order")).toBe("position.asc");
});

test.each([
  { title: "Another professor's draft", format: "text", published_at: null, owner_course: { professor_id: courseId } },
  { title: "Published course", format: "text", published_at: timestamp, owner_course: { professor_id: professorId } },
  { title: "Video draft", format: "video", published_at: null, owner_course: { professor_id: professorId } },
])("FR-ROLE-02 does not read lessons for preview of $title", async (course) => {
  const requests = serveCourseReads(() => Response.json([course]));

  await expect(readCoursePreview(versionId)).resolves.toMatchObject({ status: "error", code: "PERMISSION_DENIED" });
  expect(requests.map(({ pathname }) => pathname)).toEqual(["/rest/v1/course_versions"]);
});

test("FR-ROLE-02 returns the professor's paginated courses with revisions for their active drafts", async () => {
  const published = { ...draft, id: publishedId, version_number: 1, published_at: timestamp };
  const anotherCourse = { ...published, id: "another-version", course_id: "another-course" };
  const requests = serveCourseReads((resource, search) => {
    if (resource === "courses" && search.get("offset") === "0") {
      return rows([{ id: courseId, availability: "published", published, drafts: [draft] }], "0-0/2");
    }
    if (resource === "courses" && search.get("offset") === "1") {
      return rows([{ id: "another-course", availability: "archived", published: anotherCourse, drafts: [] }], "1-1/2");
    }
    if (resource === "assessment_versions") {
      return rows([
        { id: "draft-assessment", course_version_id: versionId, draft_revision: 7 },
        { id: "published-assessment", course_version_id: publishedId, draft_revision: 3 },
      ]);
    }
    throw new Error(`Unexpected course resource: ${resource}`);
  });

  await expect(listProfessorCourses()).resolves.toStrictEqual([
    { id: courseId, availability: "published", published, draft, assessmentRevisions: { "draft-assessment": 7 } },
    { id: "another-course", availability: "archived", published: anotherCourse, draft: null, assessmentRevisions: {} },
  ]);
  for (const { searchParams } of requests.filter(({ pathname }) => pathname.endsWith("/courses"))) {
    expect(searchParams.get("professor_id")).toBe(`eq.${professorId}`);
    expect(searchParams.get("drafts.published_at")).toBe("is.null");
    expect(searchParams.get("order")).toBe("updated_at.desc,id.asc");
  }
  const assessmentRequest = requests.find(({ pathname }) => pathname.endsWith("/assessment_versions"));
  expect(assessmentRequest?.searchParams.get("purpose")).toBe("eq.course");
  expect(assessmentRequest?.searchParams.get("published_at")).toBe("is.null");
});

test("FR-ROLE-02 stops a draft read when the version is unavailable to the professor", async () => {
  const requests = serveCourseReads((resource) => {
    if (resource === "course_versions") return Response.json([]);
    throw new Error(`Unexpected course resource: ${resource}`);
  });

  await expect(readCourseDraft(versionId)).resolves.toBeNull();
  expect(requests.map(({ pathname }) => pathname)).toEqual(["/rest/v1/course_versions"]);
  expect(requests[0].searchParams.get("id")).toBe(`eq.${versionId}`);
});

test.each([
  { state: "draft", publishedAt: null, currentVersion: publishedId, specialisation: "draft-specialisation" },
  { state: "current publication", publishedAt: timestamp, currentVersion: versionId, specialisation: "published-specialisation" },
  { state: "past publication", publishedAt: timestamp, currentVersion: publishedId, specialisation: null },
])("FR-COURSE-06 reads the $state with its applicable specialisations and source visibility", async ({
  publishedAt, currentVersion, specialisation,
}) => {
  const source = {
    lesson_id: lessonId, source_file_id: sourceId, original_filename: "stacks.pdf", confirmed_text: "A stack is LIFO.",
    source_review_revision: 2, confirmed_at: timestamp, position: 1, page_number: 2, slide_number: null, method: "ocr",
  };
  const lesson = {
    id: lessonId, position: 1, title: "Stacks", body_markdown: "A stack is LIFO.", required_for_completion: false,
    video_file_id: null, caption_file_id: null, transcript_markdown: null,
  };
  const requests = serveCourseReads((resource) => {
    switch (resource) {
      case "course_versions": return Response.json([{
        ...draft, published_at: publishedAt, reviewed_revision: 4, format: "text",
        completion_policy: { version: 1, lesson_confirmation: "student" },
        owner_course: { availability: "published", published: { id: currentVersion, version_number: 2 } },
      }]);
      case "lessons": return rows([lesson]);
      case "draft_course_specialisations": return rows([{ specialisation_id: "draft-specialisation" }]);
      case "course_specialisations": return rows([{ specialisation_id: "published-specialisation" }]);
      case "rpc/owned_lesson_sources": return Response.json([source]);
      case "rpc/published_course_catalogue": return rows([
        { course_id: "networks", course_version_id: "network-version", title: "Networks" },
        { course_id: "algorithms", course_version_id: "algorithms-version", title: "Algorithms" },
        { course_id: courseId, course_version_id: publishedId, title: "Data structures" },
      ]);
      case "assessment_versions":
      case "topics":
      case "specialisations":
      case "course_version_topics":
      case "course_prerequisites": return rows([]);
      default: throw new Error(`Unexpected course resource: ${resource}`);
    }
  });

  await expect(readCourseDraft(versionId)).resolves.toMatchObject({
    course: { completion_policy: { version: 1, lesson_confirmation: "student" } },
    lessons: [lesson],
    lessonSources: publishedAt === null ? { [lessonId]: [source] } : {},
    specialisationIds: specialisation ? [specialisation] : [],
    prerequisiteChoices: [{ id: "algorithms", title: "Algorithms" }, { id: "networks", title: "Networks" }],
    publicationChecks: { courseReviewed: true, lessonRequirementsSet: true, assessmentReviewComplete: false },
  });
  expect(requests.some(({ pathname }) => pathname.endsWith("/rpc/owned_lesson_sources"))).toBe(publishedAt === null);
});

test("reads new draft choices with the signed-in professor identity and creates no rows", async () => {
  const requests = serveCourseReads((resource) => {
    if (resource === "topics") return rows([{ id: "topic", name: "Topic" }]);
    if (resource === "specialisations") return rows([{ id: "area", name: "Specialisation" }]);
    if (resource === "rpc/published_course_catalogue") return rows([
      { course_id: "networks", title: "Networks" },
      { course_id: "algorithms", title: "Algorithms" },
    ]);
    throw new Error(`Unexpected course resource: ${resource}`);
  });

  await expect(readCourseDraftChoices()).resolves.toEqual({
    professorId,
    topicChoices: [{ id: "topic", name: "Topic" }],
    specialisationChoices: [{ id: "area", name: "Specialisation" }],
    prerequisiteChoices: [{ id: "algorithms", title: "Algorithms" }, { id: "networks", title: "Networks" }],
  });
  expect(requests).toHaveLength(3);
});
