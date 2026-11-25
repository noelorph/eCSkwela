import { describe, expect, test } from "vitest";
import {
  courseStatus, diagnosticNextAction, homeMetricCounts, initials, progressPercent, selectFeaturedCourse,
  type HomeCourseState,
} from "./student-home-model";

function course(id: string, state: Partial<HomeCourseState> = {}): HomeCourseState & { id: string } {
  return { id, completed: false, started: false, availability: "published", ...state };
}

describe("FR-LEARN-03 Student home featured course", () => {
  test("features the newest enrolment that is unfinished and not paused", () => {
    const enrolled = [
      course("paused", { availability: "unpublished" }),
      course("done", { completed: true }),
      course("newest-open"),
      course("older-open", { started: true }),
    ];
    expect(selectFeaturedCourse(enrolled)?.id).toBe("newest-open");
  });

  test("features an archived course because study continues in the pinned version", () => {
    expect(selectFeaturedCourse([course("archived", { availability: "archived" })])?.id).toBe("archived");
  });

  test("features nothing when every course is complete or paused, or there are none", () => {
    expect(selectFeaturedCourse([course("done", { completed: true }), course("paused", { availability: "unpublished" })]))
      .toBeNull();
    expect(selectFeaturedCourse([])).toBeNull();
  });
});

describe("FR-LEARN-03 course status labels", () => {
  test("reports completion before a later pause", () => {
    expect(courseStatus(course("a", { completed: true, availability: "unpublished" })))
      .toEqual({ label: "Course complete", tone: "success" });
  });

  test("marks unfinished unpublished courses as paused", () => {
    expect(courseStatus(course("a", { started: true, availability: "unpublished" })))
      .toEqual({ label: "Study paused", tone: "warning" });
  });

  test("distinguishes started from only enrolled", () => {
    expect(courseStatus(course("a", { started: true }))).toEqual({ label: "Course in progress", tone: "progress" });
    expect(courseStatus(course("a"))).toEqual({ label: "Enrolled", tone: "neutral" });
  });
});

describe("FR-LEARN-06 Student home metric counts", () => {
  test("counts unfinished, paused and completed enrolments separately", () => {
    expect(homeMetricCounts([
      course("open"),
      course("paused", { availability: "unpublished" }),
      course("done", { completed: true }),
      course("done-then-paused", { completed: true, availability: "unpublished" }),
    ])).toEqual({ inProgress: 2, paused: 1, completed: 2 });
  });

  test("returns zeros with no enrolments", () => {
    expect(homeMetricCounts([])).toEqual({ inProgress: 0, paused: 0, completed: 0 });
  });
});

describe("FR-DIAG-01 and FR-DIAG-03 diagnostic action on Student home", () => {
  const version = { id: "version" };
  const result = { id: "result" };

  test("starts a first diagnostic as the primary action", () => {
    expect(diagnosticNextAction({ version, inProgress: null, completed: [] }))
      .toEqual({ kind: "start", label: "Start diagnostic", variant: "primary" });
  });

  test("offers a secondary retake after a completed result", () => {
    expect(diagnosticNextAction({ version, inProgress: null, completed: [result] }))
      .toEqual({ kind: "start", label: "Retake", variant: "secondary" });
  });

  test("resumes an unfinished attempt before offering a new one", () => {
    expect(diagnosticNextAction({ version, inProgress: { id: "open" }, completed: [] }))
      .toEqual({ kind: "resume", label: "Resume diagnostic", variant: "primary", attemptId: "open" });
    expect(diagnosticNextAction({ version: null, inProgress: { id: "open" }, completed: [result] }))
      .toEqual({ kind: "resume", label: "Resume retake", variant: "secondary", attemptId: "open" });
  });

  test("offers nothing when no diagnostic is published and none is open", () => {
    expect(diagnosticNextAction({ version: null, inProgress: null, completed: [result] })).toBeNull();
  });
});

describe("NFR-UX-01 Student home display helpers", () => {
  test("bounds progress to 0–100 and treats an empty total as zero", () => {
    expect(progressPercent(3, 7)).toBeCloseTo(42.857, 2);
    expect(progressPercent(9, 7)).toBe(100);
    expect(progressPercent(-1, 7)).toBe(0);
    expect(progressPercent(0, 0)).toBe(0);
  });

  test("builds initials from the first and last name", () => {
    expect(initials("Juan Dela Cruz")).toBe("JC");
    expect(initials("  maria  ")).toBe("M");
    expect(initials("   ")).toBe("");
  });
});
