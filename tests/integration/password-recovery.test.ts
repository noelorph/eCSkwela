import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test, vi } from "vitest";
import {
  beginPasswordRecovery,
  readPasswordRecoveryForm,
  replaceRecoveredPassword,
} from "../../src/lib/accounts/password-recovery";
import {
  assertHostedTestConfiguration,
  createFixtureRecoveryToken,
  createFixtureRunId,
  createFixtureUser,
  deleteFixtureUser,
} from "../support/hosted-project";

vi.mock("server-only", () => ({}));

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
    const [recovery, duplicate] = await Promise.all([
      beginPasswordRecovery(token),
      beginPasswordRecovery(token),
    ]);
    expect(duplicate).toBeNull();
    if (!recovery) throw new Error("Expected a provider-authorized recovery context");
    await expect(beginPasswordRecovery(token)).resolves.toBeNull();

    const formId = await readPasswordRecoveryForm(recovery.handle);
    if (!formId) throw new Error("Expected a live recovery context to authorize the form");
    const outcomes = await Promise.all([
      replaceRecoveredPassword(recovery.handle, formId, { password: firstPassword, confirmation: firstPassword }),
      replaceRecoveredPassword(recovery.handle, formId, { password: secondPassword, confirmation: secondPassword }),
    ]);
    expect([...outcomes].sort()).toEqual(["changed", "invalid-link"]);
    await expect(readPasswordRecoveryForm(recovery.handle)).resolves.toBeNull();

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
