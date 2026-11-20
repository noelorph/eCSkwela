import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { applicationDecisionSchema } from "../../src/lib/validation/application-decision";

test("FR-ROLE-04 validates application decisions before the admin business operation", () => {
  const valid = { applicationId: randomUUID(), decision: "approved", reason: " Reviewed " };
  expect(applicationDecisionSchema.parse(valid).reason).toBe("Reviewed");
  expect(applicationDecisionSchema.safeParse({ ...valid, applicationId: "invalid" }).success).toBe(false);
  expect(applicationDecisionSchema.safeParse({ ...valid, decision: "admin" }).success).toBe(false);
  expect(applicationDecisionSchema.safeParse({ ...valid, reason: " " }).success).toBe(false);
  expect(applicationDecisionSchema.safeParse({ ...valid, reviewerId: randomUUID() }).success).toBe(false);
});
