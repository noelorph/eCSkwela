import { beforeEach, expect, test, vi } from "vitest";
import { revokeCurrentSession } from "../../src/lib/access/revoke-session";

const { createClient, createVerifier } = vi.hoisted(() => ({
  createClient: vi.fn(),
  createVerifier: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/src/lib/supabase/server", () => ({ createClient }));
vi.mock("@supabase/supabase-js", () => ({ createClient: createVerifier }));

const signOut = vi.fn();
const getSession = vi.fn();
const accessState = vi.fn();
const commitCookies = vi.fn();

beforeEach(() => {
  vi.resetAllMocks();
  getSession.mockResolvedValue({ data: { session: { access_token: "fixture" } }, error: null });
  createClient.mockResolvedValue({
    client: {
      auth: {
        getUser: vi.fn().mockResolvedValue({ data: { user: {} }, error: null }),
        getSession,
        signOut,
      },
    },
    commitCookies,
    url: "https://example.test",
    key: "fixture",
  });
  createVerifier.mockReturnValue({ rpc: accessState });
  accessState.mockResolvedValueOnce({ data: "student", error: null });
  signOut.mockResolvedValue({ error: null });
});

test("FR-AUTH-04 ordering commits cookies only after server revocation and denial are confirmed", async () => {
  accessState.mockResolvedValueOnce({ data: null, error: null });

  await expect(revokeCurrentSession()).resolves.toBe(true);
  expect(createClient).toHaveBeenCalledWith({ deferCookieWrites: true });
  expect(signOut).toHaveBeenCalledWith({ scope: "local" });
  expect(accessState).toHaveBeenCalledTimes(2);
  expect(accessState.mock.invocationCallOrder[0]).toBeLessThan(signOut.mock.invocationCallOrder[0]);
  expect(signOut.mock.invocationCallOrder[0]).toBeLessThan(accessState.mock.invocationCallOrder[1]);
  expect(accessState.mock.invocationCallOrder[1]).toBeLessThan(commitCookies.mock.invocationCallOrder[0]);
});

test("FR-AUTH-04 leaves cookies intact when remote sign-out fails", async () => {
  signOut.mockResolvedValue({ error: new Error("Sign-out failed") });

  await expect(revokeCurrentSession()).resolves.toBe(false);
  expect(accessState).toHaveBeenCalledTimes(1);
  expect(commitCookies).not.toHaveBeenCalled();
});

test("FR-AUTH-04 fails closed when the verified identity has no session", async () => {
  getSession.mockResolvedValue({ data: { session: null }, error: null });

  await expect(revokeCurrentSession()).resolves.toBe(false);
  expect(createVerifier).not.toHaveBeenCalled();
  expect(signOut).not.toHaveBeenCalled();
  expect(commitCookies).not.toHaveBeenCalled();
});

test.each([
  { data: "student", error: null },
  { data: null, error: new Error("Session verification failed") },
])("FR-AUTH-04 leaves cookies intact when revocation cannot be confirmed (%#)", async (result) => {
  accessState.mockResolvedValueOnce(result);

  await expect(revokeCurrentSession()).resolves.toBe(false);
  expect(signOut).toHaveBeenCalledOnce();
  expect(commitCookies).not.toHaveBeenCalled();
});
