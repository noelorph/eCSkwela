import { describe, expect, test } from "vitest";
import { currentSection } from "./current-section";

describe("NFR-UX-01 sidebar marks the current section", () => {
  test("matches the student home exactly", () => {
    expect(currentSection("student", "/student", "")).toBe("home");
  });

  test("marks Saved only for the saved catalogue view", () => {
    expect(currentSection("student", "/student/courses", "?view=saved")).toBe("saved");
    expect(currentSection("student", "/student/courses", "")).toBe("courses");
    expect(currentSection("student", "/student/courses", "?view=other")).toBe("courses");
  });

  test("keeps the parent section current on nested pages", () => {
    expect(currentSection("student", "/student/courses/abc/learn", "?lesson=resume")).toBe("courses");
    expect(currentSection("student", "/student/diagnostic", "")).toBe("diagnostic");
    expect(currentSection("admin", "/admin/applications/123", "")).toBe("applications");
  });

  test("distinguishes the recommendations workspace from saved learning paths", () => {
    expect(currentSection("student", "/student/recommendations", "")).toBe("recommendations");
    expect(currentSection("student", "/student/recommendations/abc", "")).toBe("recommendations");
    expect(currentSection("student", "/student/paths", "")).toBe("paths");
    expect(currentSection("student", "/student/paths/abc", "")).toBe("paths");
  });

  test("does not treat a shared prefix as a match", () => {
    expect(currentSection("student", "/student/coursesx", "")).toBeNull();
  });

  test("marks nothing for pages outside the role's links", () => {
    expect(currentSection("student", "/student/attempts/abc", "")).toBeNull();
    expect(currentSection("professor", "/settings/profile", "")).toBeNull();
  });
});
