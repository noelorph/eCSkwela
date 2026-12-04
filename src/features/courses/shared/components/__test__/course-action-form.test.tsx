import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { CourseActionForm } from "../course-action-form";
import type { CourseActionState } from "../../types/action-state";

const action = async (state: CourseActionState) => state;

describe("NFR-UX-01 course action form", () => {
  test("submits its hidden fields with a themed button of the requested variant", () => {
    const html = renderToStaticMarkup(
      <CourseActionForm action={action} fields={{ course_id: "c1" }} label="Enroll" pendingMessage="Enrolling" variant="secondary" />,
    );
    expect(html).toContain('<input type="hidden" name="course_id" value="c1"/>');
    expect(html).toMatch(/<button type="submit" [^>]*data-variant="secondary"[^>]*>.*Enroll<\/button>/);
    expect(html).not.toContain("action-spinner");
    expect(html).not.toContain("data-phase-one-action");
  });

  test("names the button with its context when several share a label", () => {
    const html = renderToStaticMarkup(
      <CourseActionForm action={action} label="Save course" pendingMessage="Saving course" labelContext="Data Structures" />,
    );
    expect(html).toContain('aria-label="Save course (Data Structures)"');
  });
});
