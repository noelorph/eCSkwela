import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "vitest";
import {
  assertHostedTestConfiguration,
  createFixtureConfirmation,
  createFixtureRunId,
  deleteFixtureUser,
} from "../support/hosted-project";

test("FR-AUTH-01 rejects sign-in until Supabase confirms the email address", async () => {
  const { origin, publishableKey } = assertHostedTestConfiguration();
  const client = createClient(origin, publishableKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const runId = createFixtureRunId();
  const email = `${runId}-confirmation@example.com`;
  const password = randomUUID();
  const { userId, token } = await createFixtureConfirmation(runId, email, password);

  try {
    const unconfirmed = await client.auth.signInWithPassword({ email, password });
    expect(unconfirmed.error?.code).toBe("email_not_confirmed");
    expect(unconfirmed.data.session).toBeNull();

    const confirmation = await client.auth.verifyOtp({ type: "signup", token_hash: token });
    expect(confirmation.error).toBeNull();
    const confirmed = await client.auth.signInWithPassword({ email, password });
    expect(confirmed.error).toBeNull();
    expect(confirmed.data.session?.user.id).toBe(userId);
  } finally {
    await deleteFixtureUser(runId, userId);
  }
}, 30_000);
