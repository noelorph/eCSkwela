import { expect, test } from "vitest";
import { profileNameSchema } from "../../src/lib/validation/profile";

test("FR-ROLE-04 trims names and rejects empty or overlong input", () => {
  expect(profileNameSchema.parse("  Fixture Student  ")).toBe("Fixture Student");
  expect(profileNameSchema.safeParse("   ").success).toBe(false);
  expect(profileNameSchema.safeParse("x".repeat(201)).success).toBe(false);
  expect(profileNameSchema.safeParse({ full_name: "Fixture Student" }).success).toBe(false);
});

test("FR-ROLE-04 limits trimmed names to 200 UTF-16 code units", () => {
  const fullName = "É".repeat(198) + "𐀀";
  expect(profileNameSchema.parse(`\t\u00a0${fullName}\ufeff`)).toBe(fullName);
  expect(profileNameSchema.safeParse(fullName + "A").success).toBe(false);
});
