import { randomUUID } from "node:crypto";
import { AuthApiError, createClient } from "@supabase/supabase-js";
import { expect, test, vi } from "vitest";
import { changeAccountPassword } from "../../src/lib/accounts/change-password";
import { revokeCurrentSession } from "../../src/lib/access/revoke-session";
import {
  assertHostedTestConfiguration, assignFixtureAdministrator, createFixtureRunId, createFixtureUser, deleteFixtureUser,
} from "../support/hosted-project";
import { authenticatorCode } from "../support/authenticator-code";

const createServerClient = vi.hoisted(() => vi.fn());
vi.mock("server-only", () => ({}));
vi.mock("@/src/lib/supabase/server", () => ({ createClient: createServerClient, hasAuthSessionCookie: async () => false }));

test("FR-AUTH-05 and FR-AUTH-06 protect password changes and revoke only the current confirmed session", async () => {
  const { origin, publishableKey } = assertHostedTestConfiguration();
  const options = { auth: { persistSession: false, autoRefreshToken: false } };
  const runId = createFixtureRunId();
  const password = randomUUID();
  const replacement = randomUUID();
  const email = `${runId}-session-user@example.com`;
  const owner = await createFixtureUser(runId, email, password, {
    full_name: "Account Session Fixture", requested_role: "student",
  });
  let reviewerId: string | undefined;
  const client = createClient(origin, publishableKey, options);
  const other = createClient(origin, publishableKey, options);
  const reviewer = createClient(origin, publishableKey, options);

  try {
    const fields = { currentPassword: password, password: replacement, confirmation: replacement };
    expect((await client.auth.signInWithPassword({ email, password })).error).toBeNull();
    expect((await changeAccountPassword(fields, client)).status).toBe("denied");
    const reviewerEmail = `${runId}-session-reviewer@example.com`;
    reviewerId = await createFixtureUser(runId, reviewerEmail, password);
    expect((await reviewer.auth.signInWithPassword({ email: reviewerEmail, password })).error).toBeNull();
    const enrollment = await reviewer.auth.mfa.enroll({ factorType: "totp" });
    if (enrollment.error) throw new Error("Could not prepare the review fixture");
    expect((await reviewer.auth.mfa.challengeAndVerify({
      factorId: enrollment.data.id, code: authenticatorCode(enrollment.data.totp.secret),
    })).error).toBeNull();
    await assignFixtureAdministrator(runId, reviewerId, reviewer, enrollment.data.id);
    const application = await client.from("account_applications").select("id").single();
    if (application.error) throw new Error("Could not read the account fixture application");
    expect((await reviewer.rpc("review_application_decision", {
      application_id: application.data.id, decision: "approved", decision_reason: runId,
    })).error).toBeNull();

    expect(await changeAccountPassword({ ...fields, confirmation: "different" }, client))
      .toMatchObject({ status: "invalid", fields: { confirmation: expect.any(String) } });
    expect(await changeAccountPassword({ ...fields, currentPassword: "" }, client))
      .toMatchObject({ status: "invalid", fields: { currentPassword: expect.any(String) } });

    const missing = await client.auth.updateUser({ password: replacement });
    expect(missing.error?.code).toBe("current_password_required");
    const incorrect = await client.auth.updateUser({ password: replacement, current_password: "wrong" });
    expect(incorrect.error?.code).toBe("current_password_invalid");
    const tooShort = await client.auth.updateUser({ password: "x".repeat(14), current_password: password });
    expect(tooShort.error?.code).toBe("weak_password");

    expect((await changeAccountPassword({ ...fields, currentPassword: "wrong" }, client)).status).toBe("failed");
    expect(await changeAccountPassword(fields, client)).toEqual({ status: "saved" });
    expect((await other.auth.signInWithPassword({ email, password })).error?.code).toBe("invalid_credentials");
    expect((await other.auth.signInWithPassword({ email, password: replacement })).error).toBeNull();
    expect(await other.from("profiles").select("full_name").single())
      .toMatchObject({ data: { full_name: "Account Session Fixture" }, error: null });
    expect(await other.rpc("current_access_role")).toMatchObject({ data: "student", error: null });

    const login = await client.auth.signInWithPassword({ email, password: replacement });
    const token = login.data.session?.access_token;
    if (!token) throw new Error("Could not read the current test session");
    const oldSession = createClient(origin, publishableKey, { accessToken: async () => token });
    const commitCookies = vi.fn();
    createServerClient.mockResolvedValue({ client, url: origin, key: publishableKey, commitCookies });
    const signOut = vi.spyOn(client.auth, "signOut").mockResolvedValueOnce({
      error: new AuthApiError("Fixture provider unavailable", 503, "unexpected_failure"),
    });
    expect(await revokeCurrentSession()).toBe(false);
    expect(commitCookies).not.toHaveBeenCalled();
    expect(await oldSession.rpc("current_access_role")).toMatchObject({ data: "student", error: null });

    expect(await revokeCurrentSession()).toBe(true);
    expect(signOut).toHaveBeenLastCalledWith({ scope: "local" });
    expect(commitCookies).toHaveBeenCalledTimes(1);
    expect(await oldSession.rpc("current_access_role")).toMatchObject({ data: null, error: null });
    expect(await oldSession.from("profiles").select("full_name")).toMatchObject({ data: [], error: null });
    expect(await other.rpc("current_access_role")).toMatchObject({ data: "student", error: null });
  } finally {
    const ids = reviewerId ? [owner, reviewerId] : [owner];
    const cleanup = await Promise.allSettled(ids.map((id) => deleteFixtureUser(runId, id)));
    if (cleanup.some((result) => result.status === "rejected")) throw new Error("Account session fixture cleanup failed");
  }
}, 90_000);
