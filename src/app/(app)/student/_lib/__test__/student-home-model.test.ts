import { describe, expect, test } from "vitest";
import type { CourseState } from "@/src/features/learning/progress/presentation/course-status";
import { homeMetricCounts, selectFeaturedCourse } from "../student-home-model";

function course(id: string, state: Partial<CourseState> = {}): CourseState & { id: string } {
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
