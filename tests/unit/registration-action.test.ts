import { beforeEach, expect, test, vi } from "vitest";
import { register, resendConfirmation } from "../../src/app/actions/registration";

const { createClient, redirect } = vi.hoisted(() => ({
  createClient: vi.fn(),
  redirect: vi.fn(),
}));

vi.mock("@/src/lib/supabase/server", () => ({ createClient }));
vi.mock("next/navigation", () => ({ redirect }));

const signUp = vi.fn();
const resend = vi.fn();

beforeEach(() => {
  vi.resetAllMocks();
  createClient.mockResolvedValue({ auth: { signUp, resend } });
  signUp.mockResolvedValue({ error: null });
});

function registrationForm(role: string): FormData {
  const form = new FormData();
  form.set("full_name", "Fixture Applicant");
  form.set("email", "applicant@example.test");
  form.set("password", "fixture-password");
  form.set("requested_role", role);
  return form;
}

test.each(["student", "professor"])("FR-AUTH-01 submits a %s application and routes to confirmation", async (role) => {
  await register({ message: "" }, registrationForm(role));

  expect(signUp).toHaveBeenCalledWith({
    email: "applicant@example.test",
    password: "fixture-password",
    options: { data: { full_name: "Fixture Applicant", requested_role: role } },
  });
  expect(redirect).toHaveBeenCalledWith("/confirm-email");
});

test("FR-AUTH-01 rejects a public administrator request before calling Auth", async () => {
  await expect(register({ message: "" }, registrationForm("admin")))
    .resolves.toEqual({
      message: "Check your name, email, password, and requested role.",
      fields: { requestedRole: "Select Student or Professor." },
    });
  expect(createClient).not.toHaveBeenCalled();
  expect(redirect).not.toHaveBeenCalled();
});

test("FR-AUTH-01 routes duplicate registration to the same confirmation screen", async () => {
  signUp.mockResolvedValue({ error: { code: "user_already_exists" } });

  await register({ message: "" }, registrationForm("student"));

  expect(redirect).toHaveBeenCalledWith("/confirm-email");
});

test("FR-AUTH-01 reports provider failure without claiming registration completed", async () => {
  signUp.mockResolvedValue({ error: { code: "unexpected_failure" } });

  await expect(register({ message: "" }, registrationForm("student")))
    .resolves.toEqual({ message: "Registration could not be completed. Try again." });
  expect(redirect).not.toHaveBeenCalled();
});

test("FR-AUTH-01 returns a safe retry message for a transport failure", async () => {
  signUp.mockRejectedValue(new Error("Provider connection failed"));

  await expect(register({ message: "" }, registrationForm("student")))
    .resolves.toEqual({ message: "Registration could not be completed. Try again." });
  expect(redirect).not.toHaveBeenCalled();
});

test("FR-AUTH-01 uses the provider cooldown and avoids inventing a duration", async () => {
  const form = registrationForm("student");
  resend.mockResolvedValueOnce({ error: { status: 429, message: "Try again after 42 seconds" } });
  resend.mockResolvedValueOnce({ error: { status: 429, message: "Rate limit exceeded" } });
  await expect(resendConfirmation({ message: "" }, form)).resolves.toMatchObject({ retry: { seconds: 42 } });
  await expect(resendConfirmation({ message: "" }, form)).resolves.toEqual({
    message: "The email provider has limited resend requests. Try again later.",
  });
});

test("FR-AUTH-01 handles confirmation resend transport failure without provider details", async () => {
  resend.mockRejectedValue(new Error("Private transport detail"));
  await expect(resendConfirmation({ message: "" }, registrationForm("student")))
    .resolves.toEqual({ message: "The resend request could not be completed. Try again.", failed: true });
});
