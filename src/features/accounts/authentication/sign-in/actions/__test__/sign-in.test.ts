import { beforeEach, expect, test, vi } from "vitest";
import { signIn } from "../sign-in";

const { createClient, redirect } = vi.hoisted(() => ({
  createClient: vi.fn(),
  redirect: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/src/infrastructure/supabase/server", () => ({ createClient }));
vi.mock("next/navigation", () => ({ redirect }));

const signInWithPassword = vi.fn();
const getUser = vi.fn();
const signOut = vi.fn();
const rpc = vi.fn();
const commitCookies = vi.fn();

beforeEach(() => {
  vi.resetAllMocks();
  createClient.mockResolvedValue({
    client: { auth: { signInWithPassword, getUser, signOut }, rpc },
    commitCookies,
  });
  signInWithPassword.mockResolvedValue({ data: { session: {} }, error: null });
  getUser.mockResolvedValue({ data: { user: { email_confirmed_at: "verified" } }, error: null });
});

function credentials(email = "student@example.test", password = "fixture password"): FormData {
  const form = new FormData();
  form.set("email", email);
  form.set("password", password);
  return form;
}

test.each([
  [credentials("invalid"), { email: "Enter a valid email address." }],
  [credentials(undefined, ""), { password: "Enter your password." }],
] as const)(
  "FR-AUTH-04 rejects malformed credentials before contacting Auth (%#)",
  async (form, fields) => {
    await expect(signIn({ message: "" }, form)).resolves.toEqual({ message: "Enter a valid email and password.", fields });
    expect(createClient).not.toHaveBeenCalled();
  },
);

test("FR-AUTH-04 uses one error for invalid credentials and missing access without committing either session", async () => {
  const expected = "Sign-in failed. Check your email and password.";
  signInWithPassword.mockResolvedValueOnce({ data: { session: null }, error: { code: "invalid_credentials" } });
  await expect(signIn({ message: "" }, credentials())).resolves.toEqual({ message: expected });
  expect(rpc).not.toHaveBeenCalled();

  rpc.mockResolvedValue({ data: null, error: null });
  await expect(signIn({ message: "" }, credentials())).resolves.toEqual({ message: expected });
  expect(signOut).toHaveBeenCalledWith({ scope: "local" });
  expect(commitCookies).not.toHaveBeenCalled();
  expect(redirect).not.toHaveBeenCalled();
});

test("FR-AUTH-04 commits only after the current access check and ignores form-supplied roles or destinations", async () => {
  const form = credentials();
  form.set("role", "admin");
  form.set("next", "/admin");
  rpc.mockImplementation(() => {
    expect(commitCookies).not.toHaveBeenCalled();
    return { data: "student", error: null };
  });

  await signIn({ message: "" }, form);
  expect(signInWithPassword).toHaveBeenCalledWith({ email: "student@example.test", password: "fixture password" });
  expect(rpc).toHaveBeenCalledWith("sign_in_access_state");
  expect(commitCookies).toHaveBeenCalledOnce();
  expect(redirect).toHaveBeenCalledWith("/student");
});
