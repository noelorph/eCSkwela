import { expect, test } from "vitest";
import { readAssessmentPolicy, readDiagnosticPolicy, readDraftAssessmentPolicy } from "../assessment-policy.schema";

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
