import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "vitest";
import {
  assertHostedTestConfiguration,
  createFixtureRunId,
  createFixtureUser,
  deleteFixtureUser,
} from "../support/hosted-project";

test("FR-AUTH-01 and FR-ROLE-04 let pending applicants read their status but deny profile access", async () => {
  const { origin, publishableKey } = assertHostedTestConfiguration();
  const runId = createFixtureRunId();
  const password = randomUUID();
  const fixtureIds: string[] = [];

  try {
    const studentEmail = `${runId}-student@example.com`;
    const studentId = await createFixtureUser(runId, studentEmail, password, {
      full_name: "Fixture Student",
      requested_role: "student",
    });
    fixtureIds.push(studentId);
    const professorId = await createFixtureUser(runId, `${runId}-professor@example.com`, password, {
      full_name: "Fixture Professor",
      requested_role: "professor",
    });
    fixtureIds.push(professorId);

    const client = createClient(origin, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error: signInError } = await client.auth.signInWithPassword({
      email: studentEmail,
      password,
    });
    expect(signInError).toBeNull();

    const pendingRole = await client.rpc("current_access_role");
    expect(pendingRole.error).toBeNull();
    expect(pendingRole.data).toBeNull();

    const applications = await client.from("account_applications")
      .select("profile_id, requested_role, status").in("profile_id", fixtureIds);
    expect(applications.error).toBeNull();
    expect(applications.data).toEqual([
      { profile_id: studentId, requested_role: "student", status: "pending" },
    ]);

    expect(await client.from("profiles").select("id").in("id", fixtureIds))
      .toMatchObject({ data: [], error: null });
    expect(await client.from("profiles").update({ full_name: "Updated Student" })
      .eq("id", studentId).select("id")).toMatchObject({ data: [], error: null });

    const deniedDecision = await client.rpc("decide_application", {
      application_id: randomUUID(),
      decision: "approved",
      decision_reason: "Ordinary applicants cannot decide applications",
    });
    expect(deniedDecision.error?.code).toBe("PGRST202");

    const deniedAssignment = await client.rpc("assign_administrator", {
      target_id: studentId,
      full_name: "Fixture Student",
      assignment_reason: "Ordinary applicants cannot assign administrators",
      expected_email: studentEmail,
      setup_session_id: randomUUID(),
      setup_authorization_id: randomUUID(),
      verified_factor_id: randomUUID(),
    });
    expect(deniedAssignment.error).not.toBeNull();

    const metadata = await client.auth.updateUser({ data: { role: "admin", approval_status: "approved" } });
    expect(metadata.error).toBeNull();
    const accessAfterMetadata = await client.rpc("sign_in_access_state");
    expect(accessAfterMetadata.error).toBeNull();
    expect(accessAfterMetadata.data).toBe("pending");
  } finally {
    const cleanup = await Promise.allSettled(fixtureIds.map((id) => deleteFixtureUser(runId, id)));
    for (const result of cleanup) {
      if (result.status === "rejected") throw result.reason;
    }
  }
}, 60_000);

test("FR-AUTH-04 and FR-ROLE-04 deny access when a verified identity has no application access row", async () => {
  const { origin, publishableKey } = assertHostedTestConfiguration();
  const runId = createFixtureRunId();
  const email = `${runId}-without-access@example.com`;
  const password = randomUUID();
  const userId = await createFixtureUser(runId, email, password);
  const client = createClient(origin, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    const login = await client.auth.signInWithPassword({ email, password });
    expect(login.error).toBeNull();
    expect(login.data.session).not.toBeNull();
    expect(await client.rpc("current_access_role")).toMatchObject({ data: null, error: null });
    expect(await client.rpc("sign_in_access_state")).toMatchObject({ data: null, error: null });
    expect(await client.from("profiles").select("id").eq("id", userId))
      .toMatchObject({ data: [], error: null });
    expect(await client.from("account_applications").select("id").eq("profile_id", userId))
      .toMatchObject({ data: [], error: null });
  } finally {
    await deleteFixtureUser(runId, userId);
  }
}, 60_000);
