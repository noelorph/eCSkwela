import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "vitest";
import { authenticatorCode } from "../support/authenticator-code";
import {
  assertHostedTestConfiguration,
  assignFixtureAdministrator,
  createFixtureRunId,
  createFixtureUser,
  deleteFixtureUser,
} from "../support/hosted-project";

test("FR-ROLE-04 limits approved owners' name changes and denies profile access after revocation", async () => {
  const { origin, publishableKey } = assertHostedTestConfiguration();
  const runId = createFixtureRunId();
  const password = randomUUID();
  const administrator = `${runId}-profile-admin@example.com`;
  const student = `${runId}-profile-student@example.com`;
  const options = { auth: { persistSession: false, autoRefreshToken: false } };
  const admin = createClient(origin, publishableKey, options);
  const owner = createClient(origin, publishableKey, options);
  const ids: string[] = [];

  try {
    const adminId = await createFixtureUser(runId, administrator, password);
    ids.push(adminId);
    const ownerId = await createFixtureUser(runId, student, password, {
      full_name: "Profile Fixture",
      requested_role: "student",
    });
    ids.push(ownerId);

    const login = await owner.auth.signInWithPassword({ email: student, password });
    expect(login.error).toBeNull();
    const session = login.data.session;
    if (!session) throw new Error("Fixture sign-in did not return a session");
    const application = await owner.from("account_applications").select("id").eq("profile_id", ownerId).single();
    if (application.error) throw new Error("The fixture application was unavailable");
    expect(await owner.rpc("current_access_role")).toMatchObject({ data: null, error: null });

    expect((await admin.auth.signInWithPassword({ email: administrator, password })).error).toBeNull();
    const factor = await admin.auth.mfa.enroll({ factorType: "totp" });
    if (factor.error) throw new Error("Could not enroll the fixture administrator");
    const mfa = await admin.auth.mfa.challengeAndVerify({
      factorId: factor.data.id,
      code: authenticatorCode(factor.data.totp.secret),
    });
    expect(mfa.error).toBeNull();
    await assignFixtureAdministrator(runId, adminId, admin, factor.data.id);
    expect(await admin.rpc("review_application_decision", {
      application_id: application.data.id,
      decision: "approved",
      decision_reason: runId,
    })).toMatchObject({ data: { status: "approved", applied: true }, error: null });

    expect(await owner.rpc("current_access_role")).toMatchObject({ data: "student", error: null });
    const sameSession = createClient(origin, publishableKey, { accessToken: async () => session.access_token });
    for (const [label, fullName] of [
      ["tabs and newlines", "\t\r\n"],
      ["nonbreaking spaces", "\u00a0\u202f"],
      ["byte-order mark", "\ufeff"],
      ["number", 123],
      ["object", { name: "Profile Fixture" }],
      ["array", ["Profile Fixture"]],
      ["boolean", true],
      ["null", null],
    ] as const) {
      expect.soft(await owner.from("profiles").update({ full_name: fullName }).eq("id", ownerId).select("id"), label)
        .toMatchObject({ data: null, error: expect.any(Object) });
    }
    expect.soft(await sameSession.from("profiles").select("full_name").eq("id", ownerId).single())
      .toMatchObject({ data: { full_name: "Profile Fixture" }, error: null });
    for (const [input, saved] of [
      ["\t\u00a0Fixture\nName\u202f\ufeff", "Fixture\nName"],
      ["\ufeff123 ", "123"],
      ["\u0085Fixture\u200b", "\u0085Fixture\u200b"],
    ]) {
      expect.soft(await owner.from("profiles").update({ full_name: input }).eq("id", ownerId)
        .select("full_name").single()).toMatchObject({ data: { full_name: saved }, error: null });
    }
    for (const fullName of ["É".repeat(200), "É".repeat(198) + "𐀀"]) {
      expect.soft(await owner.from("profiles").update({ full_name: `\t${fullName}\ufeff` }).eq("id", ownerId)
        .select("full_name").single()).toMatchObject({ data: { full_name: fullName }, error: null });
      expect(await owner.from("profiles").update({ full_name: fullName + "A" }).eq("id", ownerId)
        .select("id")).toMatchObject({ data: null, error: { code: "23514" } });
      expect.soft(await sameSession.from("profiles").select("full_name").eq("id", ownerId).single())
        .toMatchObject({ data: { full_name: fullName }, error: null });
    }
    expect(await sameSession.from("profiles").select("id").eq("id", adminId))
      .toMatchObject({ data: [], error: null });
    expect(await sameSession.from("profiles").update({ id: adminId }).eq("id", ownerId))
      .toMatchObject({ error: { code: "42501" } });
    expect(await sameSession.from("profiles").update({ full_name: "Denied write" }).eq("id", adminId).select("id"))
      .toMatchObject({ data: [], error: null });

    // A request already in flight may observe either side of revocation.
    const [signOut, racingRead] = await Promise.all([
      owner.auth.signOut({ scope: "local" }),
      sameSession.from("profiles").select("id").eq("id", ownerId),
    ]);
    expect(signOut.error).toBeNull();
    expect(racingRead.error).toBeNull();
    expect([[], [{ id: ownerId }]]).toContainEqual(racingRead.data);
    expect(await sameSession.from("profiles").select("id").eq("id", ownerId))
      .toMatchObject({ data: [], error: null });
    expect(await sameSession.from("profiles").update({ full_name: "Denied write" }).eq("id", ownerId).select("id"))
      .toMatchObject({ data: [], error: null });
    expect(await owner.auth.refreshSession({ refresh_token: session.refresh_token }))
      .toMatchObject({ data: { session: null }, error: expect.any(Error) });
  } finally {
    const cleanup = await Promise.allSettled(ids.map((id) => deleteFixtureUser(runId, id)));
    const failures = cleanup.filter((result) => result.status === "rejected");
    if (failures.length) throw new AggregateError(failures.map((failure) => failure.reason), "Profile fixture cleanup failed");
  }
}, 60_000);
