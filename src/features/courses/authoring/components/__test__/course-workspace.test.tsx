import { Children, isValidElement, type ComponentProps, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import { CourseEditor } from "../course-editor";
import { CourseReview } from "../course-review";

vi.mock("next/navigation", async (original) => ({ ...await original<typeof import("next/navigation")>(), useRouter: () => ({}) }));
vi.mock("../../actions/save-course-workspace", () => ({ saveCourseWorkspace: vi.fn() }));
vi.mock("../../actions/review-course-draft", () => ({ reviewCourseDraft: vi.fn() }));
vi.mock("../../actions/read-course-preview", () => ({ readCoursePreview: vi.fn() }));
vi.mock("../../actions/publish-course", () => ({ publishCourse: vi.fn() }));
vi.mock("@/src/features/assessments/actions/review-assessment-draft", () => ({ reviewAssessmentDraft: vi.fn() }));
vi.mock("@/src/features/courses/imports/actions/start-course-import", () => ({ startCourseImport: vi.fn() }));
vi.mock("@/src/features/courses/imports/actions/retry-course-import", () => ({ retryCourseImport: vi.fn() }));
vi.mock("@/src/features/courses/imports/actions/cancel-course-import", () => ({ cancelCourseImport: vi.fn() }));
vi.mock("@/src/features/courses/imports/actions/confirm-course-import", () => ({ confirmCourseImport: vi.fn() }));
vi.mock("@/src/features/courses/imports/actions/save-course-import-corrections", () => ({ saveCourseImportCorrections: vi.fn() }));

vi.mock("../../generation/actions", () => ({
  admitDraftGeneration: vi.fn(), readDraftGenerationStatus: vi.fn(),
  readDraftGenerationChat: vi.fn(), sendDraftGenerationChat: vi.fn(),
}));

vi.mock("../../generation/revision-actions", () => ({
  readDraftRevisionSource: vi.fn(), resolveDraftRevisionTarget: vi.fn(),
  sendDraftRevisionChat: vi.fn(), decideDraftRevisionProposal: vi.fn(),
}));

const blankCourse: ComponentProps<typeof CourseEditor>["draft"] = {
  professorId: "00000000-0000-4000-8000-000000000009",
  course: {
    id: "00000000-0000-4000-8000-000000000001",
    course_id: "00000000-0000-4000-8000-000000000002",
    title: null,
    summary: null,
    version_number: 1,
    published_at: null,
    draft_revision: 1,
    reviewed_revision: null,
    completion_policy: null,
    format: "text",
  },
  publishedVersion: null,
  availability: "unpublished",
  lessons: [],
  lessonSources: {},
  assessments: [],
  topicChoices: [],
  specialisationChoices: [],
  prerequisiteChoices: [],
  topicIds: [],
  specialisationIds: [],
  prerequisiteIds: [],
  publicationChecks: {
    courseReviewed: false,
    lessonRequirementsSet: false,
    assessmentReviewComplete: false,
  },
};

test("FR-COURSE-01 gives a blank text draft one save action, course details dialog and an extraction tab", () => {
  const html = renderToStaticMarkup(<CourseEditor draft={blankCourse} initialImport={null} />);

  const tabs = Array.from(html.matchAll(/role="tab"[^>]*aria-selected="(true|false)"[^>]*>([^<]+)<\/button>/g),
    ([, selected, label]) => ({ label, selected: selected === "true" }));
  expect(tabs).toEqual([
    { label: "Lessons", selected: true },
    { label: "Upload and extract text", selected: false },
    { label: "Assessments", selected: false },
    { label: "Review", selected: false },
  ]);
  expect(html).toMatch(/<button[^>]*>Write a lesson<\/button>/);
  expect(html).toMatch(/<button[^>]*>Import teaching materials<\/button>/);
  expect(html).toMatch(/<button[^>]*aria-controls="editor-panel-Upload-and-extract-text"[^>]*>Import materials<\/button>/);
  expect(html).toMatch(/aria-expanded="false" aria-controls="lesson-outline"><span>Lesson outline · 0 lessons<\/span>/);
  expect(html).toMatch(/<button[^>]*>Edit course details<\/button>/);
  expect(html.match(/>Save draft<\/button>/g)).toHaveLength(1);
  expect(html).not.toContain('id="lesson-title"');
});

const savedLesson = {
  id: "00000000-0000-4000-8000-000000000003",
  title: "Binary search",
  body_markdown: "Split the search space.",
  position: 1,
  required_for_completion: null,
  video_file_id: null,
  caption_file_id: null,
  transcript_markdown: null,
};

test("FR-COURSE-02 exposes student preview from the saved text lesson editor", () => {
  const draft = { ...blankCourse, lessons: [savedLesson] };
  const html = renderToStaticMarkup(<CourseEditor draft={draft} initialImport={null} />);

  const preview = html.match(/<button[^>]*>Preview as student<\/button>/)?.[0];
  expect(preview).toBeDefined();
  expect(preview).not.toContain("disabled");
  expect(html).not.toContain('aria-label="Student preview"');
});

function findChecklistButton(node: ReactNode, label: string): ((event: { currentTarget: object }) => void) | undefined {
  for (const child of Children.toArray(node)) {
    if (!isValidElement<{ children?: ReactNode; companion?: { children: ReactNode }; onClick?: (event: { currentTarget: object }) => void }>(child)) continue;
    if (child.type === "button" && child.props.children === label) return child.props.onClick;
    const nested = findChecklistButton(child.props.companion?.children ?? child.props.children, label);
    if (nested) return nested;
  }
}

test.each([
  {
    name: "a missing title",
    course: blankCourse.course,
    lessons: [savedLesson],
    destination: { detailsField: "course-title" },
  },
  {
    name: "a missing summary",
    course: { ...blankCourse.course, title: "Search algorithms" },
    lessons: [savedLesson],
    destination: { detailsField: "course-summary" },
  },
  {
    name: "an empty lesson body",
    course: { ...blankCourse.course, title: "Search algorithms", summary: "Compare search techniques." },
    lessons: [savedLesson, { ...savedLesson, id: "00000000-0000-4000-8000-000000000004", body_markdown: "" }],
    destination: { tab: "Lessons", lessonId: "00000000-0000-4000-8000-000000000004", focusId: "lesson-body" },
  },
])("FR-COURSE-06 directs the checklist to the relevant field for $name", ({ course, lessons, destination }) => {
  const onResolve = vi.fn();
  const review = CourseReview({
    course: { title: course.title ?? "", summary: course.summary ?? "", lessons, lesson_confirmation: "",
      prerequisite_course_ids: [], topic_ids: [], specialisation_ids: [] },
    format: "text",
    assessments: [],
    courseReviewed: false,
    lessonRequirementsSet: false,
    selectedMedia: {},
    prerequisites: [],
    hasUnavailablePrerequisites: false,
    onPrerequisiteChange: () => {},
    onLessonRequirementChange: () => {},
    onResolve,
    checklistOpen: false,
    onToggleChecklist: () => {},
    act: () => {},
    pending: false,
    dirty: false,
    canEdit: true,
  });
  const fixContent = findChecklistButton(review, "Complete the course details and lessons");

  expect(fixContent).toBeDefined();
  const opener = {};
  fixContent?.({ currentTarget: opener });

  expect(onResolve).toHaveBeenCalledExactlyOnceWith(destination, opener);
});

test("FR-COURSE-05 displays a restored generation status with the existing manual authoring controls", () => {
  const html = renderToStaticMarkup(<CourseEditor draft={blankCourse} initialImport={null}
    initialGeneration={{ job: { id: blankCourse.course.id, state: "running", failure_code: null },
      chat: { revision: 1, types: ["true_false"], turns: [] } }} />);
  expect(html).toContain("Generating draft with the mock provider.");
  expect(html).toContain("Question types: True/false");
  expect(html).toContain("Draft chat (mock)");
  expect(html).toContain(">Write a lesson</button>");
  expect(html).toContain(">Import teaching materials</button>");
});

test("FR-COURSE-05 labels a restored live drafting job without relabelling revision chat", () => {
  const html = renderToStaticMarkup(<CourseEditor draft={blankCourse} initialImport={null}
    initialGeneration={{ job: { id: blankCourse.course.id, state: "running", failure_code: null, dispatch_mode: "live" },
      chat: { revision: 1, types: ["true_false"], turns: [] } }} />);
  expect(html).toContain("Generating draft with OpenAI.");
  expect(html).toContain("Draft chat (mock)");
});

test("FR-COURSE-05 exposes revision tools only for generated items without adding a save action", () => {
  const draft = { ...blankCourse, lessons: [savedLesson] };
  const initialGeneration = {
    job: { id: draft.course.id, state: "succeeded", failure_code: null } as const,
    chat: { revision: 1, types: [], turns: [], generatedTargets: [{ kind: "lesson" as const, lessonId: savedLesson.id }] },
  };
  const generated = renderToStaticMarkup(<CourseEditor draft={draft} initialImport={null}
    initialGeneration={initialGeneration} />);

  expect(generated).toContain(">View source</button>");
  expect(generated).toContain(">Ask chat</button>");
  expect(generated.match(/>Save draft<\/button>/g)).toHaveLength(1);

  const manual = renderToStaticMarkup(<CourseEditor draft={draft} initialImport={null}
    initialGeneration={{ ...initialGeneration, chat: { ...initialGeneration.chat, generatedTargets: [] } }} />);
  expect(manual).not.toContain(">View source</button>");
  expect(manual).not.toContain(">Ask chat</button>");
});
