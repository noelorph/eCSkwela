import { expect, test } from "vitest";
import { registrationSchema } from "../../src/lib/validation/registration";

const registration = {
  fullName: " Fixture Applicant ",
  email: "applicant@example.com",
  password: "x".repeat(15),
  requestedRole: "student",
};

test("FR-AUTH-01 accepts both supported application roles", () => {
  expect(registrationSchema.parse(registration).fullName).toBe("Fixture Applicant");
  expect(registrationSchema.safeParse({ ...registration, requestedRole: "professor" }).success).toBe(true);
});

test("FR-AUTH-01 rejects authority fields and invalid registration input", () => {
  const invalidInputs = [
    { ...registration, requestedRole: "admin" },
    { ...registration, approvalStatus: "approved" },
    { ...registration, fullName: " " },
    { ...registration, fullName: "x".repeat(201) },
    { ...registration, email: "missing-at-sign" },
    { ...registration, password: "" },
    { ...registration, password: "x".repeat(14) },
  ];
  for (const input of invalidInputs) expect(registrationSchema.safeParse(input).success).toBe(false);
});
