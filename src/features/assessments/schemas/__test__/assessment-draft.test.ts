import { randomUUID } from "node:crypto";
import { expect, test, vi } from "vitest";
import { assessmentDraftForm } from "../assessment-draft.schema";

vi.mock("server-only", () => ({}));

const draft = {
  course_version_id: randomUUID(),
  version_id: randomUUID(),
  draft_revision: "1",
  title: "Draft assessment",
  attempt_limit: "",
  feedback: "",
  assessment_required: "",
};

test("FR-ASSESS-01 rejects an answer key that refers to an option outside its question", () => {
  const parsed = assessmentDraftForm.safeParse({
    ...draft,
    passing_percentage: "",
    questions: JSON.stringify([{
      id: randomUUID(),
      type: "true_false",
      prompt: "Does a stack use last-in, first-out order?",
      options: [{ id: randomUUID(), text: "True" }, { id: randomUUID(), text: "False" }],
      correct_option_id: randomUUID(),
      explanation: null,
      topic_ids: [],
      lesson_ids: [],
    }]),
  });

  expect(parsed.success).toBe(false);
  expect(parsed.error?.issues.map(({ path }) => path)).toContainEqual(["questions", 0, "correct_option_id"]);
});

test.each([
  ["", ""],
  ["000.5", "0.5"],
  [".5", "0.5"],
  ["5.", "5"],
  ["1.e+02", "100"],
  ["66.67", "66.67"],
  ["99.999999999999999", "99.999999999999999"],
  ["50.00000000000000000001", "50.00000000000000000001"],
])("FR-ASSESS-04 parses passing percentage %j without rounding", (input, expected) => {
  expect(assessmentDraftForm.safeParse({ ...draft, passing_percentage: input }))
    .toMatchObject({ success: true, data: { passing_percentage: expected } });
});

test.each([
  ["1e-400", /^0\.0{399}1$/],
  ["1e-16383", /^0\.0{16382}1$/],
])("FR-ASSESS-04 retains a nonzero passing percentage of %s", (input, expected) => {
  expect(assessmentDraftForm.safeParse({ ...draft, passing_percentage: input }))
    .toMatchObject({ success: true, data: { passing_percentage: expect.stringMatching(expected) } });
});

test.each([
  "100.000000000000001", "1.00000000000000001e2", "-0.1", "Infinity", "1e-", ".", "1e-16384", "1e99999999999999999999",
])("FR-ASSESS-04 rejects a passing percentage of %s at the field boundary", (input) => {
  const parsed = assessmentDraftForm.safeParse({ ...draft, passing_percentage: input });
  expect(parsed.success).toBe(false);
  expect(parsed.error?.issues.map(({ path }) => path)).toContainEqual(["passing_percentage"]);
});
