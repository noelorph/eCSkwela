import { expect, test } from "vitest";
import { profileNameSchema } from "../../src/lib/validation/profile";

test("FR-ROLE-04 trims names and rejects empty or overlong input", () => {
  expect(profileNameSchema.parse("  Fixture Student  ")).toBe("Fixture Student");
  expect(profileNameSchema.safeParse("   ").success).toBe(false);
  expect(profileNameSchema.safeParse("x".repeat(201)).success).toBe(false);
  expect(profileNameSchema.safeParse({ full_name: "Fixture Student" }).success).toBe(false);
});
