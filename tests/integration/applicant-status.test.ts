import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "vitest";
import { authenticatorCode } from "../support/authenticator-code";
import {
  assertHostedTestConfiguration,
  assignFixtureAdministrator,
  createFixtureRecoveryToken,
  createFixtureRunId,
  createFixtureUser,
  deleteFixtureUser,
} from "../support/hosted-project";

test("FR-AUTH-02 guards applicant and administrator reads of the recorded rejection reason", async () => {
  const { origin, publishableKey } = assertHostedTestConfiguration();
  const runId = createFixtureRunId();
  const password = randomUUID();
  const options = { auth: { persistSession: false, autoRefreshToken: false } };
  const admin = createClient(origin, publishableKey, options);
  const owner = createClient(origin, publishableKey, options);
  const other = createClient(origin, publishableKey, options);
  const member = createClient(origin, publishableKey, options);
  const anonymous = createClient(origin, publishableKey, options);
  const adminEmail = `${runId}-status-admin@example.com`;
  const ownerEmail = `${runId}-status-owner@example.com`;
  const otherEmail = `${runId}-status-other@example.com`;
  const memberEmail = `${runId}-status-member@example.com`;
  const ids: string[] = [];

  try {
    const adminId = await createFixtureUser(runId, adminEmail, password);
    ids.push(adminId);
    const ownerId = await createFixtureUser(runId, ownerEmail, password, {
      full_name: "Status Owner",
      requested_role: "student",
    });
    ids.push(ownerId);
    ids.push(await createFixtureUser(runId, otherEmail, password, {
      full_name: "Other Applicant",
      requested_role: "professor",
    }));
    ids.push(await createFixtureUser(runId, memberEmail, password, {
      full_name: "Approved Status Fixture",
      requested_role: "student",
    }));

    expect((await owner.auth.signInWithPassword({ email: ownerEmail, password })).error).toBeNull();
    expect((await other.auth.signInWithPassword({ email: otherEmail, password })).error).toBeNull();
    expect((await anonymous.rpc("applicant_rejection_reason")).error).not.toBeNull();
    expect((await anonymous.rpc("current_application_status")).error?.code).toBe("42501");
    expect(await owner.rpc("applicant_rejection_reason")).toMatchObject({ data: null, error: null });
    const pendingStatus = await owner.rpc("current_application_status").maybeSingle();
    expect(pendingStatus.error).toBeNull();
    expect(pendingStatus.data).toEqual({
      requested_role: "student", status: "pending", approved_role: null, rejection_reason: null,
    });
    const [ownerApplication, otherApplication] = await Promise.all([
      owner.from("account_applications").select("id").single(),
      other.from("account_applications").select("id").single(),
    ]);
    if (ownerApplication.error || otherApplication.error) throw new Error("Fixture applications could not be found");
    expect(await other.from("account_applications").select("id").eq("id", ownerApplication.data.id))
      .toMatchObject({ data: [], error: null });

    expect((await admin.auth.signInWithPassword({ email: adminEmail, password })).error).toBeNull();
    const factor = await admin.auth.mfa.enroll({ factorType: "totp" });
    if (factor.error) throw new Error("Could not enroll the fixture administrator");
    expect((await admin.auth.mfa.challengeAndVerify({
      factorId: factor.data.id,
      code: authenticatorCode(factor.data.totp.secret),
    })).error).toBeNull();
    await assignFixtureAdministrator(runId, adminId, admin, factor.data.id);

    const decision = {
      application_id: ownerApplication.data.id,
      decision: "rejected",
      decision_reason: `Applicant-facing reason ${runId}`,
    };
    const badReason = await admin.rpc("review_application_decision", { ...decision, decision_reason: " " });
    expect(badReason.error?.code).toBe("22023");
    expect(await owner.rpc("sign_in_access_state")).toMatchObject({ data: "pending", error: null });
    expect(await admin.rpc("review_application_decision", decision))
      .toMatchObject({ data: { status: "rejected", applied: true }, error: null });
    expect(await admin.rpc("review_application_decision", { ...decision, decision_reason: "Replacement reason" }))
      .toMatchObject({ data: { status: "rejected", applied: false }, error: null });

    expect(await owner.rpc("applicant_rejection_reason")).toMatchObject({ data: decision.decision_reason, error: null });
    const rejectedStatus = await owner.rpc("current_application_status").maybeSingle();
    expect(rejectedStatus.error).toBeNull();
    expect(rejectedStatus.data).toEqual({
      requested_role: "student", status: "rejected", approved_role: null, rejection_reason: decision.decision_reason,
    });
    expect(await owner.rpc("current_access_role")).toMatchObject({ data: null, error: null });
    expect(await owner.from("profiles").select("id").eq("id", ownerId))
      .toMatchObject({ data: [], error: null });
    expect(await owner.from("profiles").update({ full_name: "Denied name change" }).eq("id", ownerId).select("id"))
      .toMatchObject({ data: [], error: null });
    expect(await admin.rpc("applicant_rejection_reason")).toMatchObject({ data: null, error: null });
    expect(await admin.rpc("current_application_status").maybeSingle()).toMatchObject({ data: null, error: null });
    expect(await owner.from("account_applications").select("requested_role, status").eq("id", ownerApplication.data.id).single())
      .toMatchObject({ data: { requested_role: "student", status: "rejected" }, error: null });
    for (const column of ["reviewed_by", "reviewed_at"]) {
      const metadata = await owner.from("account_applications").select(column).eq("id", ownerApplication.data.id);
      expect(metadata.error?.code).toBe("42501");
      expect(metadata.data).toBeNull();
    }
    expect(await admin.rpc("review_applications", { application_id: ownerApplication.data.id }))
      .toMatchObject({ data: [{ id: ownerApplication.data.id, status: "rejected" }], error: null });

    expect((await admin.rpc("decide_application", {
      application_id: otherApplication.data.id,
      decision: "rejected",
      decision_reason: runId,
    })).error?.code).toBe("PGRST202");
    expect(await other.rpc("sign_in_access_state")).toMatchObject({ data: "pending", error: null });
    expect(await other.rpc("applicant_rejection_reason")).toMatchObject({ data: null, error: null });
    const otherStatus = await other.rpc("current_application_status").maybeSingle();
    expect(otherStatus.error).toBeNull();
    expect(otherStatus.data).toEqual({
      requested_role: "professor", status: "pending", approved_role: null, rejection_reason: null,
    });

    const rejected = { target_application_id: ownerApplication.data.id };
    expect(await admin.rpc("review_application_rejection_reason", rejected))
      .toMatchObject({ data: decision.decision_reason, error: null });
    expect(await admin.rpc("review_application_rejection_reason", { target_application_id: otherApplication.data.id }))
      .toMatchObject({ data: null, error: null });
    expect(await admin.rpc("review_application_rejection_reason", { target_application_id: randomUUID() }))
      .toMatchObject({ data: null, error: null });

    expect((await member.auth.signInWithPassword({ email: memberEmail, password })).error).toBeNull();
    const memberApplication = await member.from("account_applications").select("id").single();
    if (memberApplication.error) throw new Error("Could not read the member fixture application");
    expect(await admin.rpc("review_application_decision", {
      application_id: memberApplication.data.id, decision: "approved", decision_reason: runId,
    })).toMatchObject({ data: { status: "approved", applied: true }, error: null });
    const approvedStatus = await member.rpc("current_application_status").maybeSingle();
    expect(approvedStatus.error).toBeNull();
    expect(approvedStatus.data).toEqual({
      requested_role: "student", status: "approved", approved_role: "student", rejection_reason: null,
    });
    expect(await admin.rpc("review_application_rejection_reason", { target_application_id: memberApplication.data.id }))
      .toMatchObject({ data: null, error: null });
    const memberFactor = await member.auth.mfa.enroll({ factorType: "totp" });
    if (memberFactor.error) throw new Error("Could not enroll the member fixture");
    expect((await member.auth.mfa.challengeAndVerify({
      factorId: memberFactor.data.id,
      code: authenticatorCode(memberFactor.data.totp.secret),
    })).error).toBeNull();
    expect(await member.rpc("current_access_role")).toMatchObject({ data: "student", error: null });
    expect(await member.rpc("review_application_rejection_reason", rejected))
      .toMatchObject({ data: null, error: null });

    const recovery = createClient(origin, publishableKey, options);
    const recoveryToken = await createFixtureRecoveryToken(runId, memberEmail);
    expect((await recovery.auth.verifyOtp({ type: "recovery", token_hash: recoveryToken })).error).toBeNull();
    expect(await recovery.rpc("current_application_status").maybeSingle()).toMatchObject({ data: null, error: null });
    const applicantToken = (await member.auth.getSession()).data.session?.access_token;
    if (!applicantToken) throw new Error("Could not read the approved applicant fixture session");
    const revokedApplicant = createClient(origin, publishableKey, { accessToken: async () => applicantToken });
    expect((await member.auth.signOut({ scope: "local" })).error).toBeNull();
    expect(await revokedApplicant.rpc("current_application_status").maybeSingle())
      .toMatchObject({ data: null, error: null });

    const token = (await admin.auth.getSession()).data.session?.access_token;
    if (!token) throw new Error("Could not read the verified fixture session");
    const revoked = createClient(origin, publishableKey, { accessToken: async () => token });
    expect((await admin.auth.signOut({ scope: "local" })).error).toBeNull();
    expect(await revoked.rpc("review_application_rejection_reason", rejected))
      .toMatchObject({ data: null, error: null });

    const passwordOnly = createClient(origin, publishableKey, options);
    expect((await passwordOnly.auth.signInWithPassword({ email: adminEmail, password })).error).toBeNull();
    expect(await passwordOnly.rpc("sign_in_access_state")).toMatchObject({ data: "mfa_required", error: null });
    for (const client of [owner, other, passwordOnly]) {
      expect(await client.rpc("review_application_rejection_reason", rejected))
        .toMatchObject({ data: null, error: null });
    }
    expect((await anonymous.rpc("review_application_rejection_reason", rejected)).error?.code).toBe("42501");


  } finally {
    const cleanup = await Promise.allSettled(ids.map((id) => deleteFixtureUser(runId, id)));
    const failures = cleanup.filter((result) => result.status === "rejected");
    if (failures.length) throw new AggregateError(failures.map((failure) => failure.reason), "Status fixture cleanup failed");
  }
}, 60_000);
