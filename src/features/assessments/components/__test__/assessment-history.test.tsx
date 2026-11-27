import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { AssessmentHistory } from "../assessment-history";

describe("FR-ASSESS-04 assessment history", () => {
  const html = renderToStaticMarkup(<AssessmentHistory attempts={[
    { id: "e21280DD-1234-4567-8AbC-123456789ABC", attempt_number: 1, correct_count: 2, question_count: 5, submitted_at: "2026-11-20T04:00:00.000Z", passed: false },
    { id: "two", attempt_number: 2, correct_count: 5, question_count: 5, submitted_at: null, passed: true, assessment_title: "Quiz" },
  ]} />);

  test("links to the canonical attempt URL and includes the date for screen readers", () => {
    expect(html).toContain('href="/student/attempts/e21280dd-1234-4567-8abc-123456789abc"');
    expect(html).toMatch(/Attempt 1<span class="sr-only"> from <time dateTime="2026-11-20T04:00:00.000Z">/);
    expect(html).toContain("Quiz · Attempt 2");
  });

  test("shows the score and a text pass result for each attempt", () => {
    expect(html).toContain("2 of 5 correct");
    expect(html).toContain(">Did not pass<");
    expect(html).toContain(">Passed<");
  });
});
