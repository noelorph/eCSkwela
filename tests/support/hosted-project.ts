import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { authenticatorCode } from "./authenticator-code";

const PROJECT_REF = "hoshihrcjuklyyhacktd";
const TEST_ORIGIN = `https://${PROJECT_REF}.supabase.co`;
const RUN_ID_PATTERN = /^ecskwela-test-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

const ownerReadinessSchema = z.object({
  projectRef: z.literal(PROJECT_REF),
  isolatedFromProduction: z.literal(true),
  authCallbacksVerified: z.literal(true),
  providerVersions: z.object({ postgres: z.string().trim().min(1), auth: z.string().trim().min(1) }),
  billingPlan: z.literal("free"),
  freeAllocationsVerified: z.literal(true),
  additionalCost: z.literal(false),
});

const authSettingsSchema = z.object({
  external: z.object({ email: z.literal(true) }),
  disable_signup: z.literal(false),
  mailer_autoconfirm: z.literal(false),
});

export function assertHostedTestProject(url: string | undefined): string {
  if (url !== TEST_ORIGIN && url !== `${TEST_ORIGIN}/`) {
    throw new Error(`Hosted tests require ${TEST_ORIGIN}`);
  }
  return new URL(url).origin;
}

export function createFixtureRunId(): string {
  return `ecskwela-test-${randomUUID()}`;
}

export function isRunOwnedFixture(runId: string, label: string): boolean {
  const prefix = `${runId}-`;
  return RUN_ID_PATTERN.test(runId) && label.startsWith(prefix) && label.length > prefix.length;
}

export function assertHostedTestConfiguration(): { origin: string; publishableKey: string } {
  const origin = assertHostedTestProject(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!publishableKey?.startsWith("sb_publishable_")) {
    throw new Error("Hosted tests require the test project's publishable key");
  }

  let ownerReadiness: unknown;
  try {
    ownerReadiness = JSON.parse(process.env.ECSKWELA_TEST_READINESS ?? "null");
  } catch {
    throw new Error("ECSKWELA_TEST_READINESS must be a JSON owner setup record");
  }
  if (!ownerReadinessSchema.safeParse(ownerReadiness).success) {
    throw new Error("Hosted tests require the owner readiness record for OI-022 and OI-023");
  }

  return { origin, publishableKey };
}

export async function assertHostedTestReadiness(): Promise<void> {
  const { origin, publishableKey } = assertHostedTestConfiguration();
  const response = await fetch(`${origin}/auth/v1/settings`, {
    headers: { apikey: publishableKey },
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`Test project Auth settings returned HTTP ${response.status}`);

  const settings: unknown = await response.json();
  if (!authSettingsSchema.safeParse(settings).success) {
    throw new Error("Test project Auth must permit email signups and require confirmation");
  }
}

async function fixtureClient() {
  await assertHostedTestReadiness();
  const origin = assertHostedTestProject(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceRoleKey) throw new Error("Hosted fixture operations require a test service-role key");
  return createClient(origin, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export async function createFixtureUser(
  runId: string,
  email: string,
  password: string,
  registration?: { full_name: string; requested_role: "student" | "professor" },
): Promise<string> {
  if (!isRunOwnedFixture(runId, email.split("@")[0])) {
    throw new Error("Fixture email must belong to the active test run");
  }
  const client = await fixtureClient();
  const { data, error } = await client.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: registration,
  });
  if (error || !data.user) throw new Error("Could not create the hosted fixture user");
  return data.user.id;
}

export async function deleteFixtureUser(runId: string, userId: string): Promise<void> {
  const client = await fixtureClient();
  const { data, error } = await client.auth.admin.getUserById(userId);
  if (error?.status === 404) return;
  if (error || !data.user?.email || !isRunOwnedFixture(runId, data.user.email.split("@")[0])) {
    throw new Error("Refusing to delete a user outside the active test run");
  }
  const result = await client.auth.admin.deleteUser(userId);
  if (result.error && result.error.status !== 404) throw new Error("Could not delete the hosted fixture user");
  const removed = await client.auth.admin.getUserById(userId);
  if (removed.error?.status !== 404) {
    throw new Error("Could not verify removal of the hosted fixture identity");
  }
}

let operatorSession: Promise<SupabaseClient> | undefined;

export async function getHostedTestOperatorToken(): Promise<string> {
  const { origin, publishableKey } = assertHostedTestConfiguration();
  const email = process.env.ECSKWELA_TEST_PROVISIONING_OPERATOR_EMAIL;
  const password = process.env.ECSKWELA_TEST_PROVISIONING_OPERATOR_PASSWORD;
  if (!email && !password) {
    const token = process.env.ECSKWELA_TEST_PROVISIONING_OPERATOR_TOKEN;
    if (!token) throw new Error("Hosted provisioning requires test operator credentials");
    return token;
  }
  if (!email || !password) throw new Error("Set both the test operator email and password");

  operatorSession ??= (async () => {
    const client = createClient(origin, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { error } = await client.auth.signInWithPassword({ email, password });
    if (error) throw new Error("Could not sign in to the hosted test operator account");
    return client;
  })().catch((error: unknown) => {
    operatorSession = undefined;
    throw error;
  });

  const client = await operatorSession;
  const { data, error } = await client.auth.getSession();
  if (error || !data.session) {
    operatorSession = undefined;
    throw new Error("Could not refresh the hosted test operator session");
  }
  return data.session.access_token;
}

export async function assignFixtureAdministrator(
  runId: string, userId: string, setup: SupabaseClient, factorId: string,
): Promise<void> {
  const client = await fixtureClient();
  const { data, error } = await client.auth.admin.getUserById(userId);
  if (error || !data.user?.email || !isRunOwnedFixture(runId, data.user.email.split("@")[0])) {
    throw new Error("Administrator assignment requires a run-owned fixture");
  }

  const claims = await setup.auth.getClaims();
  const sessionId = z.uuid().safeParse(claims.data?.claims.session_id);
  if (claims.error || !sessionId.success) throw new Error("Fixture setup session is unavailable");

  const { origin, publishableKey } = assertHostedTestConfiguration();
  const operator = createClient(origin, publishableKey, { accessToken: getHostedTestOperatorToken });
  const authorization = await operator.rpc("authorize_administrator_setup", { target_id: userId, assignment_reason: runId });
  if (authorization.error) throw new Error("Fixture administrator setup authorization failed");
  if (authorization.data?.status === "assigned") {
    const bound = await setup.rpc("current_administrator_factor");
    if (bound.error || bound.data !== factorId) throw new Error("Fixture administrator has a different bound factor");
    return;
  }
  const authorizationId = z.uuid().safeParse(authorization.data?.authorization_id);
  if (!authorizationId.success) throw new Error("Fixture administrator setup authorization is unavailable");
  const result = await client.rpc("assign_administrator", {
    target_id: userId,
    full_name: "Fixture Administrator",
    assignment_reason: runId,
    expected_email: data.user.email.toLowerCase(),
    verified_factor_id: factorId,
    setup_session_id: sessionId.data,
    setup_authorization_id: authorizationId.data,
  });
  if (result.error || result.data !== userId) throw new Error("Fixture administrator assignment failed");
}

export async function provisionFixtureAdministrator(
  runId: string, userId: string, email: string, password: string,
): Promise<{ factorId: string; secret: string }> {
  const { origin, publishableKey } = assertHostedTestConfiguration();
  const setup = createClient(origin, publishableKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const login = await setup.auth.signInWithPassword({ email, password });
  if (login.error || login.data.user.id !== userId) throw new Error("Fixture setup sign-in failed");
  try {
    const factor = await setup.auth.mfa.enroll({ factorType: "totp" });
    if (factor.error) throw new Error("Fixture authenticator enrollment failed");
    const { id: factorId, totp: { secret } } = factor.data;
    const verification = await setup.auth.mfa.challengeAndVerify({ factorId, code: authenticatorCode(secret) });
    if (verification.error) throw new Error("Fixture authenticator verification failed");
    await assignFixtureAdministrator(runId, userId, setup, factorId);
    return { factorId, secret };
  } finally {
    await setup.auth.signOut({ scope: "local" });
  }
}

export async function createFixtureRecoveryToken(runId: string, email: string): Promise<string> {
  if (!isRunOwnedFixture(runId, email.split("@")[0])) {
    throw new Error("Recovery token requires a run-owned fixture");
  }
  const client = await fixtureClient();
  const result = await client.auth.admin.generateLink({ type: "recovery", email });
  if (result.error || !result.data.properties?.hashed_token) {
    throw new Error("Could not generate the fixture recovery token");
  }
  return result.data.properties.hashed_token;
}

export async function createFixtureConfirmation(
  runId: string,
  email: string,
  password: string,
  fullName: unknown = "Fixture Applicant",
): Promise<{ userId: string; token: string }> {
  if (!isRunOwnedFixture(runId, email.split("@")[0])) {
    throw new Error("Confirmation token requires a run-owned fixture");
  }
  const client = await fixtureClient();
  const result = await client.auth.admin.generateLink({
    type: "signup",
    email,
    password,
    options: { data: { full_name: fullName, requested_role: "professor" } },
  });
  if (result.error || !result.data.user?.id || !result.data.properties?.hashed_token) {
    throw new Error("Could not generate the fixture confirmation");
  }
  return { userId: result.data.user.id, token: result.data.properties.hashed_token };
}
