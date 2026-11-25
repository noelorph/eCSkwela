import { randomUUID } from "node:crypto";
import { expect, test, vi } from "vitest";
import { readAssessmentPolicy, readDiagnosticPolicy, readDraftAssessmentPolicy } from "../course-policy";
import { assessmentDraftForm } from "./draft-changes";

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

test("FR-ASSESS-04 requires both a stored JSON number and a valid exact course threshold", () => {
  const policy = { version: 1, passing_percentage: 50, attempt_limit: 2, feedback: "immediate" };
  expect(readAssessmentPolicy(policy, "50.00000000000000000001")).toEqual({
    ...policy, passing_percentage: "50.00000000000000000001",
  });
  expect(readAssessmentPolicy(policy, null)).toBeNull();
  expect(readAssessmentPolicy({ ...policy, passing_percentage: "50" }, "50")).toBeNull();
  expect(readAssessmentPolicy({ ...policy, passing_percentage: 100 }, "100.000000000000001")).toBeNull();
});

test("FR-ASSESS-04 keeps missing and incomplete draft policies editable", () => {
  expect(readDraftAssessmentPolicy(null, null)).toBeNull();
  expect(readDraftAssessmentPolicy({ version: 1 }, null)).toEqual({ version: 1 });
  expect(readDraftAssessmentPolicy({ passing_percentage: 66.67 }, "66.67")).toEqual({ passing_percentage: "66.67" });
  expect(readDraftAssessmentPolicy({ passing_percentage: null }, null)).toBeNull();
});

test("FR-DIAG-02 keeps the diagnostic policy available without a passing threshold", () => {
  const policy = { version: 1, feedback: "never" };
  expect(readDiagnosticPolicy(policy)).toEqual(policy);
  expect(readAssessmentPolicy(policy, null)).toBeNull();
});
