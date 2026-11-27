import { AuthSessionMissingError } from "@supabase/supabase-js";
import { beforeEach, expect, test, vi } from "vitest";
import { revokeCurrentSession } from "../revoke-current-session.server";

const { createClient, createVerifier } = vi.hoisted(() => ({
  createClient: vi.fn(),
  createVerifier: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/src/infrastructure/supabase/server", () => ({ createClient }));
vi.mock("@supabase/supabase-js", async (importOriginal) => ({
  ...await importOriginal<typeof import("@supabase/supabase-js")>(),
  createClient: createVerifier,
}));

const signOut = vi.fn();
const getUser = vi.fn();
const getSession = vi.fn();
const sessionIsLive = vi.fn();
const commitCookies = vi.fn();
const clearSessionCookies = vi.fn();

beforeEach(() => {
  vi.resetAllMocks();
  getSession.mockResolvedValue({ data: { session: { access_token: "fixture" } }, error: null });
  getUser.mockResolvedValue({ data: { user: {} }, error: null });
  createClient.mockResolvedValue({
    client: {
      auth: {
        getUser,
        getSession,
        signOut,
      },
    },
    commitCookies,
    clearSessionCookies,
    url: "https://example.test",
    key: "fixture",
  });
  createVerifier.mockReturnValue({ rpc: sessionIsLive });
  sessionIsLive.mockResolvedValueOnce({ data: true, error: null });
  signOut.mockResolvedValue({ error: null });
});

test("FR-AUTH-06 commits cookies only after the live Auth session is confirmed revoked", async () => {
  sessionIsLive.mockResolvedValueOnce({ data: false, error: null });

  await expect(revokeCurrentSession()).resolves.toBe(true);
  expect(createClient).toHaveBeenCalledWith({ deferCookieWrites: true });
  expect(signOut).toHaveBeenCalledWith({ scope: "local" });
  expect(sessionIsLive.mock.calls).toEqual([["current_auth_session_is_live"], ["current_auth_session_is_live"]]);
  expect(sessionIsLive.mock.invocationCallOrder[0]).toBeLessThan(signOut.mock.invocationCallOrder[0]);
  expect(signOut.mock.invocationCallOrder[0]).toBeLessThan(sessionIsLive.mock.invocationCallOrder[1]);
  expect(sessionIsLive.mock.invocationCallOrder[1]).toBeLessThan(commitCookies.mock.invocationCallOrder[0]);
});

test("FR-AUTH-04 leaves cookies intact when remote sign-out fails", async () => {
  signOut.mockResolvedValue({ error: new Error("Sign-out failed") });

  await expect(revokeCurrentSession()).resolves.toBe(false);
  expect(sessionIsLive).toHaveBeenCalledTimes(1);
  expect(commitCookies).not.toHaveBeenCalled();
});

test("FR-AUTH-04 fails closed when the verified identity has no session", async () => {
  getSession.mockResolvedValue({ data: { session: null }, error: null });

  await expect(revokeCurrentSession()).resolves.toBe(false);
  expect(createVerifier).not.toHaveBeenCalled();
  expect(signOut).not.toHaveBeenCalled();
  expect(commitCookies).not.toHaveBeenCalled();
});

test("FR-AUTH-06 clears stale cookies when the database confirms the session is absent", async () => {
  sessionIsLive.mockReset().mockResolvedValue({ data: false, error: null });

  await expect(revokeCurrentSession()).resolves.toBe(true);
  expect(clearSessionCookies).toHaveBeenCalledOnce();
  expect(signOut).not.toHaveBeenCalled();
  expect(commitCookies).not.toHaveBeenCalled();
});

test("FR-AUTH-06 clears stale cookies when Auth confirms the session is missing", async () => {
  getUser.mockResolvedValue({ data: { user: null }, error: new AuthSessionMissingError() });
  await expect(revokeCurrentSession()).resolves.toBe(true);
  expect(clearSessionCookies).toHaveBeenCalledOnce();
  expect(signOut).not.toHaveBeenCalled();
  expect(getSession).not.toHaveBeenCalled();
});

test("FR-AUTH-06 retries sign-out after the revocation check returns an error", async () => {
  sessionIsLive.mockResolvedValueOnce({ data: null, error: new Error("Verification unavailable") });
  sessionIsLive.mockResolvedValueOnce({ data: false, error: null });
  await expect(revokeCurrentSession()).resolves.toBe(false);
  expect(clearSessionCookies).not.toHaveBeenCalled();
  expect(commitCookies).not.toHaveBeenCalled();
  await expect(revokeCurrentSession()).resolves.toBe(true);
  expect(signOut).toHaveBeenCalledExactlyOnceWith({ scope: "local" });
  expect(clearSessionCookies).toHaveBeenCalledOnce();
});

test.each([
  { data: true, error: null },
  { data: null, error: null },
  { data: null, error: new Error("Session verification failed") },
])("FR-AUTH-04 leaves cookies intact when revocation cannot be confirmed (%#)", async (result) => {
  sessionIsLive.mockResolvedValueOnce(result);

  await expect(revokeCurrentSession()).resolves.toBe(false);
  expect(signOut).toHaveBeenCalledOnce();
  expect(commitCookies).not.toHaveBeenCalled();
});
