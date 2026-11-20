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

test("OI-004 checks known administrator sessions after provider global revocation", async () => {
  const { origin, publishableKey } = assertHostedTestConfiguration();
  const options = { auth: { persistSession: false, autoRefreshToken: false } };
  const first = createClient(origin, publishableKey, options);
  const second = createClient(origin, publishableKey, options);
  const run = createFixtureRunId();
  const email = `${run}-recovery-admin@example.com`;
  const password = randomUUID();
  const id = await createFixtureUser(run, email, password);

  try {
    const firstLogin = await first.auth.signInWithPassword({ email, password });
    expect(firstLogin.error).toBeNull();

    const factor = await first.auth.mfa.enroll({ factorType: "totp" });
    if (factor.error) throw new Error("Fixture authenticator enrolment failed");
    const verified = await first.auth.mfa.challengeAndVerify({
      factorId: factor.data.id,
      code: authenticatorCode(factor.data.totp.secret),
    });
    if (verified.error) throw new Error("Fixture authenticator verification failed");
    await assignFixtureAdministrator(run, id, first, factor.data.id);

    const secondLogin = await second.auth.signInWithPassword({ email, password });
    if (!secondLogin.data.session || secondLogin.error) throw new Error("Second fixture sign-in failed");

    const credentials = [verified.data.access_token, secondLogin.data.session.access_token];
    const readers = credentials.map((token) => createClient(origin, publishableKey, {
      accessToken: async () => token,
    }));
    const preRevoke = await Promise.all(readers.map((client) => client.rpc("sign_in_access_state")));
    expect(preRevoke.map((result) => [result.error, result.data])).toEqual([
      [null, "admin"], [null, "mfa_required"],
    ]);

    const requestedAt = new Date().toISOString();
    const revoked = await first.auth.signOut({ scope: "global" });
    expect(revoked.error).toBeNull();
    const postRevoke = await Promise.all(readers.map((client) => client.rpc("sign_in_access_state")));
    expect(postRevoke.map((result) => [result.error, result.data])).toEqual([[null, null], [null, null]]);
    console.info("OI-004 known fixture sessions denied", { requestedAt, confirmedAt: new Date().toISOString() });

    // A known-token probe cannot enumerate every session for the verified identity.
    // The spike leaves factor deletion unavailable until the owner can prove that boundary.
  } finally {
    await deleteFixtureUser(run, id);
  }
}, 60_000);
