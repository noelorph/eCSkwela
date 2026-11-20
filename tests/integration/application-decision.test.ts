import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "vitest";
import { authenticatorCode } from "../support/authenticator-code";
import {
  assertHostedTestConfiguration, assignFixtureAdministrator, createFixtureRunId, createFixtureUser, deleteFixtureUser,
} from "../support/hosted-project";

test("FR-AUTH-02 and FR-ROLE-04 two administrator sessions commit one immutable application decision", async () => {
  const { origin, publishableKey } = assertHostedTestConfiguration();
  const runId = createFixtureRunId();
  const password = randomUUID();
  const fixtureIds: string[] = [];

  async function fixture(label: string, administrator = false) {
    const email = `${runId}-${label}@example.com`;
    const userId = await createFixtureUser(runId, email, password, administrator ? undefined : {
      full_name: "Review Race Applicant", requested_role: "professor",
    });
    fixtureIds.push(userId);
    const client = createClient(origin, publishableKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const signIn = await client.auth.signInWithPassword({ email, password });
    if (signIn.error) throw new Error("Could not sign in the review fixture");
    return { client, userId };
  }

  async function verifyAdmin(userId: string, client: Awaited<ReturnType<typeof fixture>>["client"]) {
    const factor = await client.auth.mfa.enroll({ factorType: "totp" });
    if (factor.error) throw new Error("Could not enroll the review fixture");
    const verification = await client.auth.mfa.challengeAndVerify({
      factorId: factor.data.id, code: authenticatorCode(factor.data.totp.secret),
    });
    if (!verification.data?.access_token) throw new Error("Could not verify the review fixture");
    await assignFixtureAdministrator(runId, userId, client, factor.data.id);
    return verification.data.access_token;
  }

  try {
    const applicant = await fixture("applicant");
    const reviewers = [await fixture("first-reviewer", true), await fixture("second-reviewer", true)];
    const { data, error } = await applicant.client.from("account_applications").select("id").single();
    if (error) throw new Error("Could not read the review fixture application");
    const lookup = { application_id: data.id };
    const decision = { ...lookup, decision: "approved", decision_reason: runId };
    for (const { client } of [applicant, ...reviewers]) {
      expect(await client.rpc("review_applications", lookup)).toMatchObject({ data: [], error: null });
      expect((await client.rpc("review_application_decision", decision)).error?.code).toBe("42501");
    }
    const [first, second] = reviewers.map(({ client }) => client);
    const [token] = await Promise.all(reviewers.map(({ client, userId }) => verifyAdmin(userId, client)));
    const expectedFields = ["created_at", "email", "full_name", "id", "requested_role", "status"];
    const pending = await first.rpc("review_applications", lookup);
    expect(pending.error).toBeNull();
    expect(Object.keys(pending.data?.[0] ?? {}).sort()).toEqual(expectedFields);
    const responses = await Promise.all([
      first.rpc("review_application_decision", decision),
      second.rpc("review_application_decision", { ...decision, decision: "rejected" }),
    ]);
    expect(responses.map((response) => response.error)).toEqual([null, null]);
    const records = responses.map((response) => response.data);
    const winner = records.find((record) => record?.applied === true);
    expect(records.filter((record) => record?.applied === true)).toHaveLength(1);
    expect(records).toContainEqual({ status: winner?.status, applied: false });
    expect(await applicant.client.rpc("sign_in_access_state")).toMatchObject({
      data: winner?.status === "approved" ? "professor" : "rejected", error: null,
    });
    expect(await second.rpc("review_application_decision", { ...decision, decision_reason: "Retry reason" }))
      .toMatchObject({ data: { status: winner?.status, applied: false }, error: null });
    const detail = await second.rpc("review_applications", lookup);
    expect(detail).toMatchObject({ data: [{ id: lookup.application_id, status: winner?.status }], error: null });
    const revoked = createClient(origin, publishableKey, { accessToken: async () => token });
    expect((await first.auth.signOut({ scope: "local" })).error).toBeNull();
    expect(await revoked.rpc("review_applications", lookup)).toMatchObject({ data: [], error: null });
    expect((await revoked.rpc("review_application_decision", decision)).error?.code).toBe("42501");

    // Only identifiers for a disposable run are emitted for independent private-audit inspection.
    console.info("Review race evidence", { runId, applicationId: lookup.application_id, status: winner?.status });
  } finally {
    const cleanup = await Promise.allSettled(fixtureIds.map((id) => deleteFixtureUser(runId, id)));
    if (cleanup.some((result) => result.status === "rejected")) throw new Error("Review race fixture cleanup failed");
  }
}, 90_000);
