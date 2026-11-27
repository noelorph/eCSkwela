import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test, vi } from "vitest";
import { readCurrentAccess, requireCurrentAccess } from "../../src/features/accounts/access/queries/read-current-access.server";
import { readMfaState } from "../../src/features/accounts/authentication/mfa/queries/read-mfa-state.server";
import { verifyTotp } from "../../src/features/accounts/authentication/mfa/mutations/verify-totp.server";
import { getSignInDestination } from "../../src/features/accounts/authentication/sign-in/queries/get-sign-in-destination.server";
import { authenticatorCode } from "../support/authenticator-code";
import {
  assertHostedTestConfiguration,
  assignFixtureAdministrator,
  createFixtureRunId,
  createFixtureUser,
  deleteFixtureUser,
} from "../support/hosted-project";

vi.mock("server-only", () => ({}));
vi.mock("@/src/infrastructure/supabase/server", () => ({ hasAuthSessionCookie: async () => false }));

test("FR-AUTH-04 resolves sign-in from live approval, role, session, and administrator assurance", async () => {
  const { origin, publishableKey } = assertHostedTestConfiguration();
  const runId = createFixtureRunId();
  const password = randomUUID();
  const fixtureIds: string[] = [];

  async function signInFixture(label: string, requestedRole?: "student" | "professor") {
    const email = `${runId}-${label}@example.com`;
    const userId = await createFixtureUser(runId, email, password, requestedRole && {
      full_name: `Sign-in fixture ${label}`,
      requested_role: requestedRole,
    });
    fixtureIds.push(userId);
    const client = createClient(origin, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const login = await client.auth.signInWithPassword({ email, password });
    if (login.error || !login.data.session) throw new Error(`Could not sign in the ${label} fixture`);
    return { client, userId, email };
  }

  try {
    const admin = await signInFixture("admin");
    expect(await getSignInDestination(admin.client)).toBeNull();
    expect(await readCurrentAccess(admin.client)).toEqual({ status: "sign-in-required", reason: "unavailable" });

    const fixtures = [
      await signInFixture("student", "student"),
      await signInFixture("professor", "professor"),
      await signInFixture("rejected", "student"),
    ];
    const applicationIds = await Promise.all(fixtures.map(async ({ client, userId }) => {
      expect(await getSignInDestination(client)).toBe("/application-status");
      expect(await requireCurrentAccess(client)).toBeNull();
      const application = await client.from("account_applications").select("id").eq("profile_id", userId).single();
      if (application.error) throw new Error("Could not read the fixture application");
      return application.data.id;
    }));
    const reviewArgs = { application_id: applicationIds[0] };
    expect(await getSignInDestination(admin.client)).toBeNull();
    expect(await requireCurrentAccess(admin.client)).toBeNull();
    expect(await admin.client.rpc("review_applications", reviewArgs)).toMatchObject({ data: [], error: null });
    const denied = await admin.client.rpc("review_application_decision", {
      ...reviewArgs, decision: "approved", decision_reason: runId,
    });
    expect(denied.error?.code).toBe("42501");

    expect(await readMfaState(fixtures[0].client)).toEqual({ status: "denied" });
    const enrollment = await admin.client.auth.mfa.enroll({ factorType: "totp" });
    if (enrollment.error) throw new Error("Could not enroll the fixture administrator");
    const { id: factorId, totp: { secret } } = enrollment.data;
    await expect(assignFixtureAdministrator(runId, admin.userId, admin.client, factorId)).rejects.toThrow();
    expect(await admin.client.rpc("current_access_role")).toMatchObject({ data: null, error: null });

    const verification = await admin.client.auth.mfa.challengeAndVerify({ factorId, code: authenticatorCode(secret) });
    expect(verification.error).toBeNull();
    expect(await getSignInDestination(admin.client)).toBeNull();
    expect(await admin.client.rpc("review_applications", reviewArgs)).toMatchObject({ data: [], error: null });
    await Promise.all([
      assignFixtureAdministrator(runId, admin.userId, admin.client, factorId),
      assignFixtureAdministrator(runId, admin.userId, admin.client, factorId),
    ]);

    const alternate = await admin.client.auth.mfa.enroll({ factorType: "totp", friendlyName: "Alternate fixture factor" });
    if (alternate.error) throw new Error(`Could not enroll the alternate fixture factor (${alternate.error.code})`);
    const otherSession = createClient(origin, publishableKey, { auth: { persistSession: false } });
    expect((await otherSession.auth.signInWithPassword({ email: admin.email, password })).error).toBeNull();
    expect(await getSignInDestination(otherSession)).toBe("/mfa");
    expect(await readMfaState(otherSession)).toEqual({ status: "challenge", factorId });
    expect(await requireCurrentAccess(otherSession)).toBeNull();
    expect(await otherSession.from("profiles").select("id").eq("id", admin.userId))
      .toMatchObject({ data: [], error: null });
    expect(await otherSession.from("profiles").update({ full_name: "Denied name change" })
      .eq("id", admin.userId).select("id")).toMatchObject({ data: [], error: null });
    const alternateCode = authenticatorCode(alternate.data.totp.secret);
    expect(await verifyTotp(otherSession, { factorId: alternate.data.id, code: alternateCode })).toBe("unavailable");
    const alternateVerification = await otherSession.auth.mfa.challengeAndVerify({
      factorId: alternate.data.id, code: alternateCode,
    });
    expect(alternateVerification.error).toBeNull();
    expect(await requireCurrentAccess(otherSession)).toBeNull();
    expect(await otherSession.rpc("current_access_role")).toMatchObject({ data: null, error: null });
    expect(await otherSession.from("profiles").select("id").eq("id", admin.userId))
      .toMatchObject({ data: [], error: null });
    expect(await otherSession.rpc("review_applications", reviewArgs)).toMatchObject({ data: [], error: null });
    expect((await otherSession.rpc("review_application_decision", {
      ...reviewArgs, decision: "approved", decision_reason: runId,
    })).error?.code).toBe("42501");

    const verified = await admin.client.auth.getSession();
    const verifiedToken = verified.data.session?.access_token;
    if (!verifiedToken) throw new Error("Could not read the verified fixture session");
    expect(await getSignInDestination(admin.client)).toBe("/admin");
    expect(await requireCurrentAccess(admin.client)).toMatchObject({ role: "admin", userId: admin.userId });
    expect(await admin.client.from("profiles").select("full_name").eq("id", admin.userId).single())
      .toMatchObject({ data: { full_name: "Fixture Administrator" }, error: null });
    expect(await admin.client.from("profiles").update({ full_name: "Verified Fixture Administrator" })
      .eq("id", admin.userId).select("full_name").single())
      .toMatchObject({ data: { full_name: "Verified Fixture Administrator" }, error: null });
    expect(await admin.client.rpc("review_applications", reviewArgs))
      .toMatchObject({ data: [{ id: applicationIds[0], status: "pending" }], error: null });

    const outcomes = [
      { role: "student", destination: "/student", decision: "approved" },
      { role: "professor", destination: "/professor", decision: "approved" },
      { role: null, destination: "/application-status", decision: "rejected" },
    ];
    for (const [index, outcome] of outcomes.entries()) {
      expect(await admin.client.rpc("review_application_decision", {
        application_id: applicationIds[index], decision: outcome.decision, decision_reason: runId,
      })).toMatchObject({ data: { status: outcome.decision, applied: true }, error: null });
      const { client, userId, email } = fixtures[index];
      expect(await getSignInDestination(client)).toBe(outcome.destination);
      const fresh = await client.auth.signInWithPassword({ email, password });
      expect(fresh.error).toBeNull();
      expect(await getSignInDestination(client)).toBe(outcome.destination);
      const access = await requireCurrentAccess(client);
      if (outcome.role) expect(access).toMatchObject({ role: outcome.role, userId });
      else expect(access).toBeNull();
      expect(await client.rpc("review_applications", reviewArgs)).toMatchObject({ data: [], error: null });
    }

    const previousAdminSession = createClient(origin, publishableKey, {
      accessToken: async () => verifiedToken,
    });
    expect((await admin.client.auth.signOut({ scope: "local" })).error).toBeNull();
    expect(await getSignInDestination(admin.client)).toBeNull();
    expect(await requireCurrentAccess(admin.client)).toBeNull();
    expect(await verifyTotp(admin.client, { factorId, code: authenticatorCode(secret) })).toBe("unavailable");
    expect(await previousAdminSession.rpc("current_access_role")).toMatchObject({ data: null, error: null });
    expect(await previousAdminSession.rpc("review_applications", reviewArgs)).toMatchObject({ data: [], error: null });
  } finally {
    const cleanup = await Promise.allSettled(fixtureIds.map((id) => deleteFixtureUser(runId, id)));
    const failures = cleanup.filter((result) => result.status === "rejected");
    if (failures.length) throw new AggregateError(failures.map((failure) => failure.reason), "Sign-in fixture cleanup failed");
  }
}, 60_000);

test("NFR-SEC-02 denies administrator access when a live session loses its bound authenticator", async () => {
  const { origin, publishableKey } = assertHostedTestConfiguration();
  const runId = createFixtureRunId();
  const password = randomUUID();
  const email = `${runId}-mfa-admin@example.com`;
  const fixtureIds: string[] = [];
  const client = createClient(origin, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    const adminId = await createFixtureUser(runId, email, password);
    fixtureIds.push(adminId);
    const applicantId = await createFixtureUser(runId, `${runId}-mfa-applicant@example.com`, password, {
      full_name: "MFA Fixture Applicant",
      requested_role: "student",
    });
    fixtureIds.push(applicantId);

    const login = await client.auth.signInWithPassword({ email, password });
    if (login.error) throw new Error("Could not sign in the fixture administrator");
    const enrollment = await client.auth.mfa.enroll({ factorType: "totp" });
    if (enrollment.error) throw new Error("Could not enroll the fixture authenticator");
    const { id: factorId, totp: { secret } } = enrollment.data;
    const verification = await client.auth.mfa.challengeAndVerify({ factorId, code: authenticatorCode(secret) });
    if (verification.error) throw new Error("Could not verify the fixture authenticator");
    await assignFixtureAdministrator(runId, adminId, client, factorId);

    const verifiedSession = createClient(origin, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${verification.data.access_token}` } },
    });
    expect(await getSignInDestination(verifiedSession)).toBe("/admin");
    expect(await verifiedSession.rpc("current_access_role")).toMatchObject({ data: "admin", error: null });
    expect(await verifiedSession.rpc("current_administrator_factor")).toMatchObject({ data: factorId, error: null });
    const application = await verifiedSession.from("account_applications").select("id").eq("profile_id", applicantId).single();
    if (application.error) throw new Error("Could not read the pending fixture application");
    const reviewArgs = { application_id: application.data.id };
    expect(await verifiedSession.rpc("review_applications", reviewArgs))
      .toMatchObject({ data: [{ id: application.data.id, status: "pending" }], error: null });

    // Keep using the same signed AAL2 token after the provider downgrades the fixture session.
    expect((await client.auth.mfa.unenroll({ factorId })).error).toBeNull();
    expect(await verifiedSession.rpc("sign_in_access_state")).toMatchObject({ data: "mfa_required", error: null });
    expect(await getSignInDestination(verifiedSession)).toBe("/mfa");
    expect(await readCurrentAccess(verifiedSession)).toEqual({ status: "denied" });
    expect(await verifiedSession.rpc("current_access_role")).toMatchObject({ data: null, error: null });
    expect(await verifiedSession.rpc("current_administrator_factor")).toMatchObject({ data: null, error: null });
    expect(await verifiedSession.from("account_applications").select("id").eq("id", application.data.id))
      .toMatchObject({ data: [], error: null });
    expect(await verifiedSession.rpc("review_applications", reviewArgs)).toMatchObject({ data: [], error: null });
    const denied = await verifiedSession.rpc("review_application_decision", {
      ...reviewArgs, decision: "approved", decision_reason: runId,
    });
    expect(denied.error?.code).toBe("42501");
  } finally {
    const cleanup = await Promise.allSettled(fixtureIds.map((id) => deleteFixtureUser(runId, id)));
    const failures = cleanup.filter((result) => result.status === "rejected");
    if (failures.length) throw new AggregateError(failures.map((failure) => failure.reason), "MFA fixture cleanup failed");
  }
}, 60_000);
