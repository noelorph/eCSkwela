import { expect, test } from "vitest";
import { newPasswordSchema, passwordResetSchema, recoveryToken } from "../../src/lib/validation/password";

test("FR-AUTH-05 rejects mismatched, malformed, and out-of-range passwords", () => {
  expect(passwordResetSchema.safeParse({ password: "fixture-password", confirmation: "fixture-password" }).success).toBe(true);
  expect(passwordResetSchema.safeParse({ password: "fixture-password", confirmation: "wrong" }).success).toBe(false);
  expect(passwordResetSchema.safeParse({ password: "x".repeat(14), confirmation: "x".repeat(14) }).success).toBe(false);
  expect(passwordResetSchema.safeParse({ password: "x".repeat(15), confirmation: "x".repeat(15) }).success).toBe(true);
  expect(passwordResetSchema.safeParse({ password: "x".repeat(73), confirmation: "x".repeat(73) }).success).toBe(false);
  expect(recoveryToken.safeParse("not-a-provider-token").success).toBe(false);
});

test("FR-AUTH-01 and FR-AUTH-05 count Unicode characters and enforce the provider byte limit", () => {
  expect(newPasswordSchema.safeParse("😀".repeat(14)).success).toBe(false);
  expect(newPasswordSchema.safeParse("😀".repeat(15)).success).toBe(true);
  expect(newPasswordSchema.safeParse("😀".repeat(18)).success).toBe(true);
  expect(newPasswordSchema.safeParse("😀".repeat(19)).success).toBe(false);
});
