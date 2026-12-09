import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { PathDiagram } from "./path-diagram";
import { PathCourseDetails, PathCourseList } from "./path-course-list";
import { courseVersionChanged, displayedRevision, displayedSequence } from "./path-presentation";
import type { PathRevisionView } from "./path-workspace.types";

const foundations = {
  courseId: "foundations",
  courseVersionId: "v1",
  title: "Python Foundations",
  reason: "Verified completion allows optional practice.",
  optionalPractice: true,
  isAvailable: true,
  progress: "completed",
  prerequisites: [],
} as const satisfies PathRevisionView["courses"][number];

const exploration = {
  courseId: "exploration",
  courseVersionId: "v3",
  title: "Exploratory Data Analysis",
  reason: "The diagnostic measured iteration, but mean calculation is unknown.",
  optionalPractice: false,
  isAvailable: false,
  progress: "not_started",
  prerequisites: [{ courseId: "foundations", title: "Python Foundations", satisfied: true }],
} as const satisfies PathRevisionView["courses"][number];

const preview: PathRevisionView = {
  id: "preview",
  explanation: "Explore data",
  catalogueGaps: [],
  courses: [foundations, exploration],
  edges: [],
};

test("FR-PATH-04 the list and diagram detail share course links, reasons and learning state", () => {
  const props = { onWhy: () => {}, whyDisabled: false };
  const list = renderToStaticMarkup(<PathCourseList courses={preview.courses} {...props} />);
  expect(list.indexOf("Python Foundations")).toBeLessThan(list.indexOf("Exploratory Data Analysis"));
  expect(list).toContain("Optional practice");
  expect(list).toContain("Completed");
  expect(list).toContain("Unavailable");
  expect(list).toContain("Python Foundations (met)");
  expect(list).toContain("mean calculation is unknown");
  expect(list).toContain('href="/student/courses/exploration?recommendedVersion=v3"');
  expect(list).toContain('aria-label="Why this course? Exploratory Data Analysis"');
  expect(list).toContain(renderToStaticMarkup(<PathCourseDetails course={exploration} {...props} />));
});

test("FR-PATH-05 the diagram renders its selected course from the ordered revision", () => {
  const diagram = renderToStaticMarkup(<PathDiagram revision={preview} onWhy={() => {}} whyDisabled={false} />);
  expect(diagram).toContain('aria-label="1. Python Foundations"');
  expect(diagram).toContain('aria-label="2. Exploratory Data Analysis"');
  expect(diagram).toContain('aria-label="Selected course"');
  expect(diagram).toContain("Optional practice");
  expect(diagram).toContain('href="/student/courses/foundations?recommendedVersion=v1"');
});

test("FR-PATH-05 a reopened path prefers the accepted revision until the latest preview is selected", () => {
  const accepted = { ...preview, id: "accepted" };
  expect(displayedRevision({ accepted, latest: preview }, null)).toBe(accepted);
  expect(displayedRevision({ accepted, latest: preview }, preview.id)).toBe(preview);
  expect(displayedRevision({ accepted, latest: preview }, "old-preview")).toBe(accepted);
  expect(displayedRevision({ accepted: null, latest: preview }, null)).toBe(preview);
});

test("FR-PATH-05 explicit version confirmation applies to a new enrollment with a changed version", () => {
  expect(courseVersionChanged("v1", "v2", false)).toBe(true);
  expect(courseVersionChanged("v1", "v2", true)).toBe(false);
  expect(courseVersionChanged("v1", "v1", false)).toBe(false);
  expect(courseVersionChanged(undefined, "v2", false)).toBe(false);
});

test("FR-PATH-05 keeps live optional practice outside the numbered course sequence", () => {
  const { required, optional } = displayedSequence({
    ...preview, dispatchMode: "live",
    edges: [{ fromCourseId: foundations.courseId, toCourseId: exploration.courseId }],
  });
  expect(required.courses).toEqual([exploration]);
  expect(required.edges).toEqual([]);
  expect(optional).toEqual([foundations]);
  const diagram = renderToStaticMarkup(<PathDiagram revision={required} onWhy={() => {}} whyDisabled={false} />);
  expect(diagram).toContain('aria-label="1. Exploratory Data Analysis"');
  expect(diagram).not.toContain('aria-label="1. Python Foundations"');
});
