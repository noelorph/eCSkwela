import { createHash, randomBytes, randomUUID } from "node:crypto";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  beginPasswordRecovery,
  readPasswordRecoveryForm,
  replaceRecoveredPassword,
} from "../../src/lib/accounts/password-recovery";

const { createIsolatedAuthClient, updatePasswordWithAccessToken } = vi.hoisted(() => ({
  createIsolatedAuthClient: vi.fn(),
  updatePasswordWithAccessToken: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/src/lib/supabase/server", () => ({ createIsolatedAuthClient, updatePasswordWithAccessToken }));

const getUser = vi.fn();
const verifyOtp = vi.fn();
const signOut = vi.fn();
const rpc = vi.fn();
const user = { id: randomUUID() };
const providerSession = { access_token: "provider-access-credential", refresh_token: "provider-refresh-credential" };
const password = { password: "new-password-fixture", confirmation: "new-password-fixture" };
const recoveryKey = randomBytes(32).toString("base64url");

type StoredRecovery = {
  form_id: string;
  sealed_session: string | null;
  expires_at: string;
};

const records = new Map<string, StoredRecovery>();

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("PASSWORD_RECOVERY_ENCRYPTION_KEY", recoveryKey);
  vi.useFakeTimers();
  records.clear();
  createIsolatedAuthClient.mockReturnValue({
    auth: { getUser, verifyOtp, admin: { signOut } },
    rpc,
  });
  getUser.mockResolvedValue({ data: { user }, error: null });
  signOut.mockResolvedValue({ error: null });
  updatePasswordWithAccessToken.mockResolvedValue(true);
  verifyOtp.mockResolvedValue({
    data: { user, session: providerSession },
    error: null,
  });
  rpc.mockImplementation((name, args) => {
    const key = args.target_handle_digest;
    const record = records.get(key);
    if (name === "store_password_recovery") {
      const expiresAt = new Date(Date.now() + 30_000).toISOString();
      records.set(key, {
        form_id: args.target_form_id,
        sealed_session: args.target_sealed_session,
        expires_at: expiresAt,
      });
      return { data: expiresAt, error: null };
    }
    if (name === "read_password_recovery") {
      const isLive = record?.sealed_session && Date.parse(record.expires_at) > Date.now();
      return { maybeSingle: async () => ({ data: isLive ? { ...record } : null, error: null }) };
    }
    if (name === "claim_password_recovery") {
      if (!record?.sealed_session || Date.parse(record.expires_at) <= Date.now() || record.form_id !== args.target_form_id) {
        return { data: false, error: null };
      }
      record.sealed_session = null;
      return { data: true, error: null };
    }
    throw new Error("Unexpected recovery operation");
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

test("FR-AUTH-05 leaves the email link available when the server key is missing", async () => {
  vi.stubEnv("PASSWORD_RECOVERY_ENCRYPTION_KEY", undefined);
  await expect(beginPasswordRecovery(randomUUID())).resolves.toBeNull();
  expect(verifyOtp).not.toHaveBeenCalled();
});

test("FR-AUTH-05 a different server key cannot read or consume a recovery", async () => {
  const recovery = await beginPasswordRecovery(randomUUID());
  if (!recovery) throw new Error("Expected an authorized fixture");
  const formId = await readPasswordRecoveryForm(recovery.handle);
  expect(formId).toBeTruthy();

  vi.stubEnv("PASSWORD_RECOVERY_ENCRYPTION_KEY", randomBytes(32).toString("base64url"));
  await expect(readPasswordRecoveryForm(recovery.handle)).resolves.toBeNull();
  await expect(replaceRecoveredPassword(recovery.handle, formId, password)).resolves.toBe("invalid-link");
  expect(updatePasswordWithAccessToken).not.toHaveBeenCalled();

  vi.stubEnv("PASSWORD_RECOVERY_ENCRYPTION_KEY", recoveryKey);
  await expect(readPasswordRecoveryForm(recovery.handle)).resolves.toBe(formId);
});

test("FR-AUTH-05 expiry prevents reading or claiming a recovery form", async () => {
  const recovery = await beginPasswordRecovery(randomUUID());
  if (!recovery) throw new Error("Expected an authorized fixture");
  expect(recovery.maxAge).toBe(30);
  const formId = await readPasswordRecoveryForm(recovery.handle);
  expect(formId).toBeTruthy();

  vi.advanceTimersByTime(30_000);

  await expect(readPasswordRecoveryForm(recovery.handle)).resolves.toBeNull();
  await expect(replaceRecoveredPassword(recovery.handle, formId, password)).resolves.toBe("invalid-link");
  expect(updatePasswordWithAccessToken).not.toHaveBeenCalled();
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
  expect(updatePasswordWithAccessToken).not.toHaveBeenCalled();
});

test("FR-AUTH-05 a fresh application instance can read and claim the recovery once", async () => {
  const token = randomUUID();
  const recovery = await beginPasswordRecovery(token);
  if (!recovery) throw new Error("Expected an authorized fixture");
  const args = rpc.mock.calls[0]?.[1];
  const digest = createHash("sha256").update(recovery.handle).digest("hex");
  expect(args.target_handle_digest).toBe(digest);
  expect(args.target_token_fingerprint).toBe(createHash("sha256").update(token).digest("hex"));
  expect(JSON.stringify(args)).not.toContain(recovery.handle);
  expect(JSON.stringify(args)).not.toContain(providerSession.access_token);
  expect(JSON.stringify(args)).not.toContain(providerSession.refresh_token);
  expect(JSON.stringify(args)).not.toContain(token);

  vi.resetModules();
  const secondInstance = await import("../../src/lib/accounts/password-recovery");
  const formId = await secondInstance.readPasswordRecoveryForm(recovery.handle);
  expect(formId).toBeTruthy();
  expect(updatePasswordWithAccessToken).not.toHaveBeenCalled();
  await expect(secondInstance.replaceRecoveredPassword(recovery.handle, formId, {
    ...password, confirmation: "different-password",
  })).resolves.toBe("invalid-password");

  const outcomes = await Promise.all([
    secondInstance.replaceRecoveredPassword(recovery.handle, formId, password),
    replaceRecoveredPassword(recovery.handle, formId, password),
  ]);
  expect(outcomes.sort()).toEqual(["changed", "invalid-link"]);
  expect(updatePasswordWithAccessToken).toHaveBeenCalledExactlyOnceWith(providerSession.access_token, password.password);
  expect(signOut).toHaveBeenCalledWith(providerSession.access_token, "local");
  await expect(readPasswordRecoveryForm(recovery.handle)).resolves.toBeNull();
});

test.each(["recovery store", "Auth lookup"])("FR-AUTH-05 retries a pre-claim %s failure with the same recovery", async (lookup) => {
  const recovery = await beginPasswordRecovery(randomUUID());
  if (!recovery) throw new Error("Expected an authorized fixture");
  const formId = await readPasswordRecoveryForm(recovery.handle);
  const failLookup = () => {
    if (lookup === "recovery store") {
      rpc.mockReturnValueOnce({ maybeSingle: async () => ({ error: new Error("Unavailable"), data: null }) });
    } else {
      getUser.mockResolvedValueOnce({ error: { code: "unexpected_failure" }, data: { user: null } });
    }
  };

  failLookup();
  await expect(readPasswordRecoveryForm(recovery.handle)).rejects.toThrow("lookup did not complete");
  failLookup();
  await expect(replaceRecoveredPassword(recovery.handle, formId, password)).resolves.toBe("retry");
  expect(rpc.mock.calls.some(([name]) => name === "claim_password_recovery")).toBe(false);
  expect(updatePasswordWithAccessToken).not.toHaveBeenCalled();
  await expect(replaceRecoveredPassword(recovery.handle, formId, password)).resolves.toBe("changed");
  await expect(replaceRecoveredPassword(recovery.handle, formId, password)).resolves.toBe("invalid-link");
});

test("FR-AUTH-05 a lost claim response does not retry the password update or restore the recovery", async () => {
  const recovery = await beginPasswordRecovery(randomUUID());
  if (!recovery) throw new Error("Expected an authorized fixture");
  const formId = await readPasswordRecoveryForm(recovery.handle);
  const respond = rpc.getMockImplementation();
  rpc.mockImplementationOnce((name, args) => respond?.(name, args));
  rpc.mockImplementationOnce(async (name, args) => {
    expect(name).toBe("claim_password_recovery");
    expect(respond?.(name, args)).toEqual({ data: true, error: null });
    throw new Error("Claim response lost");
  });

  await expect(replaceRecoveredPassword(recovery.handle, formId, password)).resolves.toBe("failed");
  await expect(replaceRecoveredPassword(recovery.handle, formId, password)).resolves.toBe("invalid-link");
  expect(updatePasswordWithAccessToken).not.toHaveBeenCalled();
});

test.each(["rejected", "unconfirmed"])("FR-AUTH-05 a %s update leaves the recovery consumed", async (outcome) => {
  const recovery = await beginPasswordRecovery(randomUUID());
  if (!recovery) throw new Error("Expected an authorized fixture");
  const formId = await readPasswordRecoveryForm(recovery.handle);
  if (outcome === "rejected") updatePasswordWithAccessToken.mockResolvedValue(false);
  else updatePasswordWithAccessToken.mockRejectedValue(new Error("Update response lost"));

  await expect(replaceRecoveredPassword(recovery.handle, formId, password)).resolves.toBe("failed");
  await expect(replaceRecoveredPassword(recovery.handle, formId, password)).resolves.toBe("invalid-link");
  expect(updatePasswordWithAccessToken).toHaveBeenCalledTimes(1);
  expect(signOut).toHaveBeenCalledTimes(1);
});
