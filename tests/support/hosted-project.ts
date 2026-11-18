import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";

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

export async function createFixtureUser(runId: string, email: string, password: string): Promise<string> {
  if (!isRunOwnedFixture(runId, email.split("@")[0])) {
    throw new Error("Fixture email must belong to the active test run");
  }
  const client = await fixtureClient();
  const { data, error } = await client.auth.admin.createUser({ email, password, email_confirm: true });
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
}
