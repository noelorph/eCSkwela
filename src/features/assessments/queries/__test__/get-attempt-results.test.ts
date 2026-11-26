import { expect, test, vi } from "vitest";
import { courseAttemptResult } from "../get-attempt-results.server";

vi.mock("server-only", () => ({}));

test("NFR-SEC-04 exposes only the student-facing course attempt result fields", () => {
  const attempt = {
    id: "e21280dd-1234-4567-8abc-123456789abc",
    attempt_number: 2,
    submitted_at: "2026-11-27T00:00:00.000Z",
    correct_count: 3,
    question_count: 4,
    passed: true,
    assessment_version_id: "cdb59251-12cd-4c1b-8fdb-9c297a131c9b",
    enrollment: { course_id: "ab3de51c-e951-4e60-a51e-cd0ee7ef9f1d" },
    assessment: { title: "Databases" },
  };

  expect(courseAttemptResult(attempt)).toStrictEqual({
    id: "e21280dd-1234-4567-8abc-123456789abc",
    attempt_number: 2,
    submitted_at: "2026-11-27T00:00:00.000Z",
    correct_count: 3,
    question_count: 4,
    passed: true,
    assessment_title: "Databases",
  });
});
