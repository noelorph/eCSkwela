import { AuthApiError, AuthRetryableFetchError, AuthSessionMissingError } from "@supabase/supabase-js";
import { beforeEach, expect, test, vi } from "vitest";
import { verifyAuthenticator } from "@/src/features/accounts/authentication/mfa/actions/verify-authenticator";
import { reviewApplication } from "@/src/features/accounts/applications/review/actions/review-application";
import { changePassword } from "@/src/features/accounts/authentication/password/actions/change-password";
import { saveProfile } from "@/src/features/accounts/profile/actions/save-profile";
import { signIn } from "@/src/features/accounts/authentication/sign-in/actions/sign-in";
import { changeAccountPassword } from "@/src/features/accounts/authentication/password/mutations/change-account-password.server";
import { saveProfileName } from "@/src/features/accounts/profile/mutations/save-profile-name.server";

const { createClient, hasAuthSessionCookie, redirect } = vi.hoisted(() => ({
  createClient: vi.fn(),
  hasAuthSessionCookie: vi.fn(),
  redirect: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/src/infrastructure/supabase/server", () => ({ createClient, hasAuthSessionCookie }));
vi.mock("next/navigation", () => ({ redirect }));
vi.mock("next/cache", () => ({ refresh: vi.fn(), revalidatePath: vi.fn() }));

const getUser = vi.fn();
const rpc = vi.fn();
const from = vi.fn();
const signInWithPassword = vi.fn();
const signOut = vi.fn();
const updateUser = vi.fn();
const challenge = vi.fn();
const verify = vi.fn();
const commitCookies = vi.fn();
const client = { auth: { getUser, signInWithPassword, signOut, updateUser, mfa: { challenge, verify } }, rpc, from };
const providerError = new AuthRetryableFetchError("Private provider details", 0);
const user = { id: crypto.randomUUID(), email_confirmed_at: "2026-11-22T00:00:00Z" };
const passwordFields = { currentPassword: "fixture-password", password: "updated-fixture-password", confirmation: "updated-fixture-password" };
const factorId = crypto.randomUUID();

function formData(fields: Record<string, string>): FormData {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.set(name, value);
  return form;
}

beforeEach(() => {
  vi.resetAllMocks();
  createClient.mockImplementation(async (options) => options ? { client, commitCookies } : client);
  hasAuthSessionCookie.mockResolvedValue(false);
  getUser.mockResolvedValue({ data: { user }, error: null });
  redirect.mockImplementation((path) => { throw new Error(path); });
});

test.each([0, 429, 503])("NFR-SEC-01 a current-access outage (%i) stops profile and admin writes with retry guidance", async (status) => {
  rpc.mockResolvedValue({ status, data: null, error: { message: "Private provider details" } });

  await expect(saveProfileName("Updated fixture name")).resolves.toMatchObject({ status: "unavailable" });
  await expect(changeAccountPassword(passwordFields)).resolves.toEqual({ status: "unavailable" });
  await expect(reviewApplication(formData({
    application_id: crypto.randomUUID(), decision: "approved", reason: "Fixture review",
  }))).resolves.toMatchObject({ message: expect.stringMatching(/temporarily unavailable.*try again/i) });
  expect(rpc.mock.calls).toEqual(Array.from({ length: 3 }, () => ["sign_in_access_state"]));
  expect(from).not.toHaveBeenCalled();
  expect(updateUser).not.toHaveBeenCalled();
});

test("FR-AUTH-05 a password provider outage is distinct from an incorrect current password", async () => {
  rpc.mockResolvedValue({ status: 200, data: "student", error: null });
  updateUser.mockResolvedValueOnce({ data: { user: null }, error: providerError });
  updateUser.mockResolvedValueOnce({
    data: { user: null }, error: new AuthApiError("Wrong password", 400, "current_password_invalid"),
  });

  await expect(changeAccountPassword(passwordFields)).resolves.toEqual({ status: "unavailable" });
  await expect(changeAccountPassword(passwordFields)).resolves.toEqual({ status: "failed" });
});

test("FR-AUTH-04 sign-in differentiates provider outages from invalid credentials and keeps cookies staged", async () => {
  const credentials = formData({ email: "fixture@example.com", password: "fixture-password" });
  signInWithPassword.mockResolvedValueOnce({ data: { session: null, user: null }, error: providerError });
  signInWithPassword.mockResolvedValueOnce({
    data: { session: null, user: null }, error: new AuthApiError("Invalid credentials", 400, "invalid_credentials"),
  });
  signInWithPassword.mockResolvedValue({ data: { session: { user }, user }, error: null });
  rpc.mockResolvedValue({ status: 503, data: null, error: { message: "Private provider details" } });

  await expect(signIn({ message: "" }, credentials)).resolves.toMatchObject({ message: expect.stringMatching(/temporarily unavailable.*try again/i) });
  await expect(signIn({ message: "" }, credentials)).resolves.toEqual({ message: "Sign-in failed. Check your email and password." });
  await expect(signIn({ message: "" }, credentials)).resolves.toMatchObject({ message: expect.stringMatching(/temporarily unavailable.*try again/i) });
  expect(commitCookies).not.toHaveBeenCalled();
  expect(redirect).not.toHaveBeenCalled();
});

const protectedActions = [
  () => saveProfile({ status: "idle" }, formData({ full_name: "Updated fixture name" })),
  () => changePassword({ status: "idle" }, formData({
    current_password: passwordFields.currentPassword, password: passwordFields.password, confirmation: passwordFields.confirmation,
  })),
  () => reviewApplication(formData({ application_id: crypto.randomUUID(), decision: "approved", reason: "Fixture review" })),
  () => verifyAuthenticator({ status: "idle" }, formData({ factor_id: factorId, code: "123456" })),
];

test("FR-AUTH-06 submitting an open account form after Auth clears a terminal session explains expiry", async () => {
  let hasCookie = true;
  hasAuthSessionCookie.mockImplementation(async () => hasCookie);
  getUser.mockImplementation(async () => {
    hasCookie = false;
    return { data: { user: null }, error: new AuthSessionMissingError() };
  });

  for (const action of protectedActions) {
    hasCookie = true;
    await expect(action()).rejects.toThrow("/sign-in?session=expired");
  }
  expect(rpc).not.toHaveBeenCalled();
  expect(updateUser).not.toHaveBeenCalled();
  expect(commitCookies).not.toHaveBeenCalled();
});

test("FR-AUTH-06 submitting an open account form with a verified identity and a terminal database session explains session loss", async () => {
  rpc.mockImplementation(async (name) => ({
    status: 200, data: name === "current_auth_session_is_live" ? false : null, error: null,
  }));

  for (const action of protectedActions) {
    await expect(action()).rejects.toThrow("/sign-in?session=unavailable");
  }
  expect(challenge).not.toHaveBeenCalled();
  expect(updateUser).not.toHaveBeenCalled();
  expect(commitCookies).not.toHaveBeenCalled();
});

test("NFR-SEC-02 an expired MFA challenge asks for another code without committing an administrator session", async () => {
  rpc.mockImplementation(async (name) => name === "current_administrator_factor"
    ? { status: 200, data: factorId, error: null }
    : { status: 200, data: "mfa_required", error: null });
  challenge.mockResolvedValue({ data: { id: crypto.randomUUID() }, error: null });
  verify.mockResolvedValue({
    data: null, error: new AuthApiError("Challenge expired", 422, "mfa_challenge_expired"),
  });

  await expect(verifyAuthenticator({ status: "idle" }, formData({ factor_id: factorId, code: "123456" })))
    .resolves.toMatchObject({ status: "error", message: expect.stringMatching(/current code/i) });
  expect(commitCookies).not.toHaveBeenCalled();
  expect(redirect).not.toHaveBeenCalled();
});

test("NFR-SEC-02 verification reports temporary provider failure and commits cookies only after confirmed access", async () => {
  rpc.mockImplementation(async (name) => name === "current_administrator_factor"
    ? { status: 200, data: factorId, error: null }
    : { status: 200, data: "mfa_required", error: null });
  challenge.mockResolvedValue({ data: { id: crypto.randomUUID() }, error: null });
  verify.mockResolvedValueOnce({ data: null, error: providerError });
  verify.mockResolvedValueOnce({ data: null, error: new AuthApiError("Invalid code", 422, "mfa_verification_failed") });
  verify.mockImplementationOnce(async () => {
    rpc.mockResolvedValueOnce({ status: 503, data: null, error: { message: "Private provider details" } });
    return { data: { user }, error: null };
  });
  const form = formData({ factor_id: factorId, code: "123456" });
  const idle = { status: "idle" } as const;

  await expect(verifyAuthenticator(idle, form)).resolves.toMatchObject({
    status: "unavailable", message: expect.stringMatching(/try again/i),
  });
  await expect(verifyAuthenticator(idle, form)).resolves.toMatchObject({
    status: "error", message: expect.stringMatching(/check the code/i),
  });
  await expect(verifyAuthenticator(idle, form)).resolves.toMatchObject({
    status: "unavailable", message: expect.stringMatching(/try again/i),
  });
  expect(commitCookies).not.toHaveBeenCalled();
  expect(redirect).not.toHaveBeenCalled();
});
