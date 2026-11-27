import { describe, expect, test } from "vitest";
import { courseStatus, type CourseState } from "../course-status";

function course(id: string, state: Partial<CourseState> = {}): CourseState & { id: string } {
  return { id, completed: false, started: false, availability: "published", ...state };
}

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
