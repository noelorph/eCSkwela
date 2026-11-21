import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  beginPasswordRecovery,
  readPasswordRecoveryForm,
  replaceRecoveredPassword,
} from "../../src/lib/accounts/password-recovery";

const { createIsolatedAuthClient } = vi.hoisted(() => ({ createIsolatedAuthClient: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/src/lib/supabase/server", () => ({ createIsolatedAuthClient }));

const getUser = vi.fn();
const verifyOtp = vi.fn();
const updateUser = vi.fn();
const signOut = vi.fn();
const user = { id: "fixture-user" };
const password = { password: "new-password", confirmation: "new-password" };

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  createIsolatedAuthClient.mockReturnValue({ auth: { getUser, verifyOtp, updateUser, signOut } });
  getUser.mockResolvedValue({ data: { user }, error: null });
  signOut.mockResolvedValue({ error: null });
  updateUser.mockResolvedValue({ error: null });
  verifyOtp.mockResolvedValue({
    data: { user, session: { expires_at: Math.floor(Date.now() / 1000) + 30 } },
    error: null,
  });
});

afterEach(async () => {
  await vi.runOnlyPendingTimersAsync();
  vi.useRealTimers();
});

test("FR-AUTH-05 expires the form by the provider's deadline", async () => {
  const recovery = await beginPasswordRecovery(randomUUID());
  if (!recovery) throw new Error("Expected an authorized fixture");
  const formId = await readPasswordRecoveryForm(recovery.handle);
  expect(formId).toBeTruthy();

  await vi.advanceTimersByTimeAsync(30_000);

  await expect(readPasswordRecoveryForm(recovery.handle)).resolves.toBeNull();
  await expect(replaceRecoveredPassword(recovery.handle, formId, password)).resolves.toBe("invalid-link");
  expect(updateUser).not.toHaveBeenCalled();
  expect(signOut).toHaveBeenCalledWith({ scope: "local" });
});

test("FR-AUTH-05 refuses a revoked session and a form from another recovery", async () => {
  const first = await beginPasswordRecovery(randomUUID());
  const second = await beginPasswordRecovery(randomUUID());
  if (!first || !second) throw new Error("Expected two authorized fixtures");
  const firstFormId = await readPasswordRecoveryForm(first.handle);

  await expect(replaceRecoveredPassword(second.handle, firstFormId, password)).resolves.toBe("invalid-link");
  await expect(replaceRecoveredPassword(second.handle, undefined, password)).resolves.toBe("invalid-link");

  getUser.mockResolvedValue({ data: { user: null }, error: { code: "session_not_found" } });
  await expect(readPasswordRecoveryForm(first.handle)).resolves.toBeNull();
  await expect(replaceRecoveredPassword(first.handle, firstFormId, password)).resolves.toBe("invalid-link");
  expect(updateUser).not.toHaveBeenCalled();
});
