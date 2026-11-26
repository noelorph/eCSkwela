import { expect, test } from "vitest";
import { describeAttempts, describeFeedback } from "../assessment-policy-labels";

test.each([
  [0, "0"],
  [null, "Unlimited"],
  ["unavailable", "Unavailable"],
] as const)("FR-ASSESS-04 displays the remaining attempts state %s as %s", (remaining, label) => {
  expect(describeAttempts(remaining)).toBe(label);
});

test("FR-ASSESS-04 identifies a policy that withholds answer feedback", () => {
  expect(describeFeedback("never")).toBe("Answers and explanations are withheld");
});
