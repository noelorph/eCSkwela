import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "vitest";
import {
  assertHostedTestConfiguration,
  createFixtureConfirmation,
  createFixtureRunId,
  deleteFixtureUser,
} from "../support/hosted-project";

test("FR-AUTH-01 and FR-ROLE-04 expose foundation tables without exposing anonymous rows", async () => {
  const { origin, publishableKey } = assertHostedTestConfiguration();
  const client = createClient(origin, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  for (const table of ["profiles", "account_applications"]) {
    const { data, error } = await client.from(table).select("id").limit(1);

    if (error?.code === "42501") continue;
    expect(error, `Expected ${table} to exist in the foundation schema`).toBeNull();
    expect(data).toEqual([]);
  }
});

test("FR-AUTH-01 and NFR-SEC-01 require password sign-in to read a confirmed application", async () => {
  const { origin, publishableKey } = assertHostedTestConfiguration();
  const client = createClient(origin, publishableKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const run = createFixtureRunId();
  const email = `${run}-confirmation-access@example.com`;
  const password = randomUUID();
  const boundaryName = `\t\u00a0${"É".repeat(198)}𐀀\ufeff`;
  const { userId, token } = await createFixtureConfirmation(run, email, password, boundaryName);

  try {
    const confirmation = await client.auth.verifyOtp({ type: "signup", token_hash: token });
    expect(confirmation.error).toBeNull();
    expect(confirmation.data.user?.id).toBe(userId);
    expect(confirmation.data.session).not.toBeNull();
    expect(await client.rpc("sign_in_access_state")).toMatchObject({ data: null, error: null });
    expect(await client.rpc("current_access_role")).toMatchObject({ data: null, error: null });
    expect(await client.from("account_applications").select("id").eq("profile_id", userId))
      .toMatchObject({ data: [], error: null });

    expect((await client.auth.signInWithPassword({ email, password })).error).toBeNull();
    expect((await client.auth.refreshSession()).error).toBeNull();
    expect(await client.rpc("sign_in_access_state")).toMatchObject({ data: "pending", error: null });
    const profile = await client.from("profiles").select("id").eq("id", userId);
    expect(profile.error).toBeNull();
    expect(profile.data).toEqual([]);
    const applications = await client.from("account_applications")
      .select("status, requested_role").eq("profile_id", userId);
    expect(applications.error).toBeNull();
    expect(applications.data).toEqual([{ status: "pending", requested_role: "professor" }]);
    const role = await client.rpc("current_access_role");
    expect(role.error).toBeNull();
    expect(role.data).toBeNull();
  } finally {
    await deleteFixtureUser(run, userId);
  }
}, 60_000);

test.each([
  { kind: "over-limit BMP", fullName: "É".repeat(201) },
  { kind: "over-limit supplementary", fullName: "É".repeat(199) + "𐀀" },
  { kind: "whitespace-only", fullName: "\t\u00a0\ufeff" },
  { kind: "number", fullName: 123 },
  { kind: "object", fullName: { name: "Fixture Applicant" } },
])("FR-AUTH-01 confirms email without provisioning an application for a $kind name", async ({ fullName }) => {
  const { origin, publishableKey } = assertHostedTestConfiguration();
  const client = createClient(origin, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const run = createFixtureRunId();
  const email = `${run}-invalid-confirmation-name@example.com`;
  const password = randomUUID();
  const { userId, token } = await createFixtureConfirmation(run, email, password, fullName);

  try {
    const confirmation = await client.auth.verifyOtp({ type: "signup", token_hash: token });
    expect(confirmation.error).toBeNull();
    expect(confirmation.data.user?.id).toBe(userId);
    expect(confirmation.data.session).not.toBeNull();
    expect((await client.auth.signInWithPassword({ email, password })).error).toBeNull();
    expect(await client.rpc("sign_in_access_state")).toMatchObject({ data: null, error: null });
    expect(await client.rpc("current_access_role")).toMatchObject({ data: null, error: null });
    expect(await client.from("account_applications").select("id").eq("profile_id", userId))
      .toMatchObject({ data: [], error: null });
  } finally {
    await deleteFixtureUser(run, userId);
  }
}, 60_000);
