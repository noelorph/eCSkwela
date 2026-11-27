import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { register } from "../register";
import { resendConfirmation } from "../resend-confirmation";

const { createClient, createIsolatedAuthClient, redirect } = vi.hoisted(() => ({
  createClient: vi.fn(),
  createIsolatedAuthClient: vi.fn(),
  redirect: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/src/infrastructure/supabase/server", () => ({ createClient, createIsolatedAuthClient }));
vi.mock("next/navigation", () => ({ redirect }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => cooldown ? { value: cooldown } : undefined, set: setCookie }),
  headers: async () => new Headers({ host: "demo.example.test", "x-forwarded-proto": "https" }),
}));

const signUp = vi.fn();
const resend = vi.fn();
let cooldown: string | undefined;
const setCookie = vi.fn();
const now = Date.parse("2026-11-21T12:00:00Z");
const resendMessage = "Check your inbox and spam folder for a confirmation email. If it does not arrive, try again when resend is available.";

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(now);
  cooldown = undefined;
  setCookie.mockImplementation((_, value: string) => { cooldown = value; });
  createClient.mockResolvedValue({ auth: { signUp } });
  createIsolatedAuthClient.mockReturnValue({ auth: { resend } });
  signUp.mockResolvedValue({ error: null });
  resend.mockResolvedValue({ error: null });
});

afterEach(() => vi.useRealTimers());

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
  expect(setCookie).toHaveBeenCalledWith("ecskwela-confirmation-resend", String(now + 60_000),
    expect.objectContaining({ httpOnly: true, secure: true, path: "/confirm-email", maxAge: 60 }));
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

test.each([
  ["unknown", { code: "user_not_found" }],
  ["confirmed", null],
  ["unconfirmed", { status: 429, message: "Try again after 42 seconds" }],
  ["unavailable", { status: 503, message: "Provider details" }],
])("FR-AUTH-01 returns the same browser cooldown and feedback for a %s address", async (status, error) => {
  const form = new FormData();
  const email = `${status}@example.test`;
  form.set("email", email);
  resend.mockResolvedValueOnce({ error });
  await expect(resendConfirmation({ message: "" }, form)).resolves.toEqual({
    message: resendMessage, retry: { seconds: 60, until: now + 60_000 },
  });
  expect(resend).toHaveBeenCalledExactlyOnceWith({ type: "signup", email });
  expect(createIsolatedAuthClient).toHaveBeenCalledOnce();
  expect(createClient).not.toHaveBeenCalled();
});

test("FR-AUTH-01 retains the same cooldown after transport failure and enforces it across email changes", async () => {
  resend.mockRejectedValue(new Error("Private transport detail"));
  await expect(resendConfirmation({ message: "" }, registrationForm("student")))
    .resolves.toEqual({ message: resendMessage, retry: { seconds: 60, until: now + 60_000 } });
  const other = registrationForm("student");
  other.set("email", "other@example.test");
  vi.setSystemTime(now + 10_000);
  await expect(resendConfirmation({ message: "" }, other))
    .resolves.toEqual({ message: resendMessage, retry: { seconds: 50, until: now + 60_000 } });
  expect(resend).toHaveBeenCalledTimes(1);

  vi.setSystemTime(now + 60_000);
  await expect(resendConfirmation({ message: "" }, other))
    .resolves.toEqual({ message: resendMessage, retry: { seconds: 60, until: now + 120_000 } });
  expect(resend).toHaveBeenLastCalledWith({ type: "signup", email: "other@example.test" });
});
