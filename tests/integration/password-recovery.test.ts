import { createHash, randomBytes, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  beginPasswordRecovery,
  readPasswordRecoveryForm,
  replaceRecoveredPassword,
} from "../../src/features/accounts/authentication/password/recovery/password-recovery.server";
import {
  assertHostedTestConfiguration,
  createFixtureRecoveryToken,
  createFixtureRunId,
  createFixtureUser,
  deleteFixtureUser,
} from "../support/hosted-project";

vi.mock("server-only", () => ({}));
const recoveryKey = randomBytes(32).toString("base64url");
beforeEach(() => vi.stubEnv("PASSWORD_RECOVERY_ENCRYPTION_KEY", recoveryKey));
afterEach(() => vi.unstubAllEnvs());

test("FR-AUTH-05 accepts one recovery exchange and one password replacement", async () => {
  const runId = createFixtureRunId();
  const email = `${runId}-password-recovery@example.com`;
  const oldPassword = randomUUID();
  const firstPassword = randomUUID();
  const secondPassword = randomUUID();
  const { origin, publishableKey } = assertHostedTestConfiguration();
  const client = createClient(origin, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const userId = await createFixtureUser(runId, email, oldPassword, {
    full_name: "Fixture Applicant",
    requested_role: "student",
  });

  try {
    const token = await createFixtureRecoveryToken(runId, email);
    const exchanges = await Promise.all([
      beginPasswordRecovery(token),
      beginPasswordRecovery(token),
    ]);
    expect(exchanges.filter(Boolean)).toHaveLength(1);
    const recovery = exchanges.find(Boolean);
    if (!recovery) throw new Error("Expected a provider-authorized recovery context");
    await expect(beginPasswordRecovery(token)).resolves.toBeNull();

    // A different Vercel instance has a fresh module and client but the same Supabase database.
    vi.resetModules();
    const nextInstance = await import("../../src/features/accounts/authentication/password/recovery/password-recovery.server");
    const formId = await nextInstance.readPasswordRecoveryForm(recovery.handle);
    if (!formId) throw new Error("Expected a live recovery context to authorize the form");
    const claimArgs = {
      target_handle_digest: createHash("sha256").update(recovery.handle).digest("hex"),
      target_form_id: formId,
    };
    expect(Boolean((await client.rpc("claim_password_recovery", claimArgs)).error)).toBe(true);
    expect((await client.auth.signInWithPassword({ email, password: oldPassword })).error).toBeNull();
    const otherSessionClaim = await client.rpc("claim_password_recovery", claimArgs);
    expect(otherSessionClaim.error).toBeNull();
    expect(otherSessionClaim.data).toBe(false);
    expect((await client.auth.signOut({ scope: "local" })).error).toBeNull();

    // Capture the disposable fixture's recovery JWT from the real Auth request in memory.
    let recoveryAccessToken: string | undefined;
    const providerFetch = globalThis.fetch;
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
      const requestUrl = new URL(input instanceof Request ? input.url : input);
      if (requestUrl.origin === origin && requestUrl.pathname === "/auth/v1/user" && init?.method === "PUT") {
        recoveryAccessToken = new Headers(init.headers).get("Authorization")?.replace(/^Bearer /, "");
      }
      return providerFetch(input, init);
    });
    const outcomes = await Promise.all([
      replaceRecoveredPassword(recovery.handle, formId, { password: firstPassword, confirmation: firstPassword }),
      nextInstance.replaceRecoveredPassword(recovery.handle, formId, { password: secondPassword, confirmation: secondPassword }),
    ]).finally(() => fetchSpy.mockRestore());
    expect([...outcomes].sort()).toEqual(["changed", "invalid-link"]);
    await expect(readPasswordRecoveryForm(recovery.handle)).resolves.toBeNull();
    if (!recoveryAccessToken) throw new Error("Expected a fixture recovery update request");
    const revokedSession = createClient(origin, publishableKey, {
      accessToken: async () => recoveryAccessToken ?? null,
    });
    expect(await revokedSession.rpc("current_auth_session_is_live")).toMatchObject({ data: false, error: null });

    const winningPassword = outcomes[0] === "changed" ? firstPassword : secondPassword;
    const losingPassword = outcomes[0] === "changed" ? secondPassword : firstPassword;
    for (const invalidPassword of [oldPassword, losingPassword]) {
      const { error } = await client.auth.signInWithPassword({ email, password: invalidPassword });
      expect(error?.code).toBe("invalid_credentials");
    }
    const login = await client.auth.signInWithPassword({ email, password: winningPassword });
    expect(login.error).toBeNull();
    const access = await client.rpc("sign_in_access_state");
    expect(access.error).toBeNull();
    expect(access.data).toBe("pending");
  } finally {
    await deleteFixtureUser(runId, userId);
  }
}, 30_000);

test("FR-AUTH-05 denies recovery after the provider revokes its session", async () => {
  const runId = createFixtureRunId();
  const email = `${runId}-revoked-recovery@example.com`;
  const oldPassword = randomUUID();
  const newPassword = randomUUID();
  const { origin, publishableKey } = assertHostedTestConfiguration();
  const client = createClient(origin, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const userId = await createFixtureUser(runId, email, oldPassword);

  try {
    const token = await createFixtureRecoveryToken(runId, email);
    const recovery = await beginPasswordRecovery(token);
    if (!recovery) throw new Error("Expected a provider-authorized recovery context");
    const formId = await readPasswordRecoveryForm(recovery.handle);
    if (!formId) throw new Error("Expected a live recovery context to authorize the form");

    expect((await client.auth.signInWithPassword({ email, password: oldPassword })).error).toBeNull();
    // Both sessions belong to the disposable fixture account.
    expect((await client.auth.signOut({ scope: "global" })).error).toBeNull();
    await expect(readPasswordRecoveryForm(recovery.handle)).resolves.toBeNull();
    await expect(replaceRecoveredPassword(recovery.handle, formId, {
      password: newPassword,
      confirmation: newPassword,
    })).resolves.toBe("invalid-link");

    expect((await client.auth.signInWithPassword({ email, password: newPassword })).error?.code)
      .toBe("invalid_credentials");
    expect((await client.auth.signInWithPassword({ email, password: oldPassword })).error).toBeNull();
  } finally {
    await deleteFixtureUser(runId, userId);
  }
}, 30_000);
