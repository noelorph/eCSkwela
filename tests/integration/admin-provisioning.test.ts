import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { promisify } from "node:util";
import { createClient } from "@supabase/supabase-js";
import { expect, test, vi } from "vitest";
import { provisionTrustedAdministrator } from "../../scripts/provision-trusted-administrator";
import { authenticatorCode } from "../support/authenticator-code";
import {
  assertHostedTestConfiguration,
  createFixtureConfirmation,
  createFixtureRunId,
  createFixtureUser,
  deleteFixtureUser,
} from "../support/hosted-project";

const execute = promisify(execFile);

test("FR-AUTH-03 requires supervised verification before owner assignment", async () => {
  const { origin, publishableKey } = assertHostedTestConfiguration();
  const ref = new URL(origin).hostname.split(".")[0];
  const run = createFixtureRunId();
  const email = `${run}-operator@example.com`;
  const password = randomUUID();
  const userId = await createFixtureUser(run, email, password);
  const args = ["--project-ref", ref, "--user-id", userId, "--email", email, "--setup-reference", run];

  function runCommand(flags: string[]) {
    return execute(process.execPath, ["scripts/provision-trusted-administrator.ts", ...flags], {
      env: { ...process.env, SUPABASE_URL: origin },
      timeout: 15_000,
    });
  }

  try {
    const dryRun = await runCommand(args);
    expect(JSON.parse(dryRun.stdout)).toEqual({
      status: "dry-run", projectRef: ref, userId, email, reference: run,
    });
    await expect(runCommand([...args, "--confirm", "approve"])).rejects.toMatchObject({ code: 1 });
    await expect(runCommand([...args, "--email", "other@example.com"])).rejects.toMatchObject({ code: 1 });
    await expect(runCommand([...args, "--project-ref", ref])).rejects.toMatchObject({ code: 1 });
    await expect(runCommand(args.map((argument) => argument === ref ? "aaaaaaaaaaaaaaaaaaaa" : argument)))
      .rejects.toMatchObject({ code: 1, stdout: '{"status":"denied"}\n' });

    const user = createClient(origin, publishableKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const assignment = {
      target_id: userId, full_name: "Fixture", assignment_reason: run,
      expected_email: email, verified_factor_id: randomUUID(), setup_session_id: randomUUID(),
      setup_authorization_id: randomUUID(),
    };
    expect((await user.rpc("assign_administrator", assignment)).error?.code).toBe("42501");
    expect((await user.auth.signInWithPassword({ email, password })).error).toBeNull();
    expect((await user.rpc("sign_in_access_state")).data).toBeNull();
    expect((await user.rpc("assign_administrator", assignment)).error?.code).toBe("42501");
    expect((await user.rpc("authorize_administrator_setup", {
      target_id: userId, assignment_reason: run,
    })).error?.code).toBe("42501");

    const confirmed = [...args, "--confirm", `ASSIGN ADMIN ${ref} ${email}`];
    await expect(runCommand(confirmed)).rejects.toMatchObject({ code: 1 });
    vi.stubEnv("SUPABASE_URL", origin);
    const operatorToken = process.env.ECSKWELA_TEST_PROVISIONING_OPERATOR_TOKEN;
    const secretKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!operatorToken || !secretKey) throw new Error("Hosted provisioning checks require test operator and service credentials");
    vi.stubEnv("SUPABASE_PROVISIONING_OPERATOR_TOKEN", undefined);
    const noOperator = vi.fn(async () => "123456");
    expect(await provisionTrustedAdministrator(confirmed, noOperator)).toEqual({ status: "denied" });
    expect(noOperator).not.toHaveBeenCalled();
    vi.stubEnv("SUPABASE_PROVISIONING_OPERATOR_TOKEN", operatorToken);
    expect(await provisionTrustedAdministrator(confirmed, async () => "invalid")).toEqual({ status: "denied" });
    expect(await user.rpc("current_access_role")).toMatchObject({ data: null, error: null });

    const existing = await user.auth.mfa.enroll({ factorType: "totp", friendlyName: "Existing fixture factor" });
    if (existing.error) throw new Error(`Could not enroll a pre-existing factor (${existing.error.code})`);
    const elevated = await user.auth.mfa.challengeAndVerify({
      factorId: existing.data.id, code: authenticatorCode(existing.data.totp.secret),
    });
    expect(elevated.error).toBeNull();
    const claims = await user.auth.getClaims();
    const sessionId = claims.data?.claims.session_id;
    if (claims.error || typeof sessionId !== "string") throw new Error("Missing verified target session");
    const service = createClient(origin, secretKey, { auth: { persistSession: false } });
    const deniedAssignment = await service.rpc("assign_administrator", {
      ...assignment, verified_factor_id: existing.data.id, setup_session_id: sessionId,
    });
    expect(deniedAssignment.error?.code).toBe("42501");
    expect(await user.rpc("current_access_role")).toMatchObject({ data: null, error: null });
    expect(await provisionTrustedAdministrator(confirmed, async (prompt) => {
      if ("secret" in prompt) return authenticatorCode(prompt.secret);
      expect(prompt.existingFactorId).toBe(existing.data.id);
      return authenticatorCode(existing.data.totp.secret);
    }))
      .toEqual({ status: "assignment-confirmed" });
    const bound = await user.rpc("current_administrator_factor");
    expect(bound.error).toBeNull();
    expect(bound.data).toEqual(expect.any(String));
    expect(bound.data).not.toBe(existing.data.id);
    expect(await user.rpc("current_access_role")).toMatchObject({ data: null, error: null });
    const retry = vi.fn(async () => "invalid");
    expect(await provisionTrustedAdministrator(confirmed, retry)).toEqual({ status: "assignment-confirmed" });
    expect(retry).not.toHaveBeenCalled();
    console.info("Provisioning audit evidence", { targetId: userId, factorId: bound.data, reference: run });

    expect((await user.auth.signInWithPassword({ email, password })).error).toBeNull();
    expect(await user.rpc("sign_in_access_state")).toMatchObject({ data: "mfa_required", error: null });
    expect(await user.rpc("current_access_role")).toMatchObject({ data: null, error: null });
  } finally {
    vi.unstubAllEnvs();
    await deleteFixtureUser(run, userId);
  }
}, 60_000);

test("FR-AUTH-03 rejects a non-string administrator name and keeps the setup ticket usable", async () => {
  const { origin, publishableKey } = assertHostedTestConfiguration();
  const operatorToken = process.env.ECSKWELA_TEST_PROVISIONING_OPERATOR_TOKEN;
  const secretKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!operatorToken || !secretKey) throw new Error("Hosted provisioning checks require test operator and service credentials");
  const run = createFixtureRunId();
  const email = `${run}-admin-name@example.com`;
  const password = randomUUID();
  const userId = await createFixtureUser(run, email, password);
  const user = createClient(origin, publishableKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const operator = createClient(origin, publishableKey, { accessToken: async () => operatorToken });
  const service = createClient(origin, secretKey, { auth: { persistSession: false } });

  try {
    expect((await user.auth.signInWithPassword({ email, password })).error).toBeNull();
    const factor = await user.auth.mfa.enroll({ factorType: "totp" });
    if (factor.error) throw new Error("Could not enroll the fixture administrator");
    expect((await user.auth.mfa.challengeAndVerify({
      factorId: factor.data.id,
      code: authenticatorCode(factor.data.totp.secret),
    })).error).toBeNull();
    const claims = await user.auth.getClaims();
    const sessionId = claims.data?.claims.session_id;
    if (claims.error || typeof sessionId !== "string") throw new Error("Missing verified target session");
    const authorization = await operator.rpc("authorize_administrator_setup", {
      target_id: userId, assignment_reason: run,
    });
    if (authorization.error || typeof authorization.data?.authorization_id !== "string") {
      throw new Error("Fixture administrator setup authorization is unavailable");
    }
    const assignment = {
      target_id: userId, assignment_reason: run, expected_email: email,
      verified_factor_id: factor.data.id, setup_session_id: sessionId,
      setup_authorization_id: authorization.data.authorization_id,
    };

    expect(await service.rpc("assign_administrator", { ...assignment, full_name: 123 }))
      .toMatchObject({ data: null, error: expect.any(Object) });
    expect(await user.rpc("current_access_role")).toMatchObject({ data: null, error: null });
    expect(await service.rpc("assign_administrator", { ...assignment, full_name: "\t\u00a0123\ufeff" }))
      .toMatchObject({ data: userId, error: null });
    expect(await user.from("profiles").select("full_name").eq("id", userId).single())
      .toMatchObject({ data: { full_name: "123" }, error: null });
  } finally {
    await deleteFixtureUser(run, userId);
  }
}, 60_000);

test("FR-AUTH-03 refuses an unverified identity and an existing applicant without changing access", async () => {
  const { origin, publishableKey } = assertHostedTestConfiguration();
  const ref = new URL(origin).hostname.split(".")[0];
  const run = createFixtureRunId();
  const email = `${run}-applicant@example.com`;
  const password = randomUUID();
  const { userId, token } = await createFixtureConfirmation(run, email, password);
  const client = createClient(origin, publishableKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const args = [
    "--project-ref", ref,
    "--user-id", userId, "--email", email, "--setup-reference", run,
    "--confirm", `ASSIGN ADMIN ${ref} ${email}`,
  ];

  try {
    vi.stubEnv("SUPABASE_URL", origin);
    const operatorToken = process.env.ECSKWELA_TEST_PROVISIONING_OPERATOR_TOKEN;
    if (!operatorToken) throw new Error("Hosted provisioning checks require a test operator session");
    vi.stubEnv("SUPABASE_PROVISIONING_OPERATOR_TOKEN", operatorToken);
    const readCode = vi.fn(async () => "123456");
    expect(await provisionTrustedAdministrator(args, readCode)).toEqual({ status: "denied" });
    expect(readCode).not.toHaveBeenCalled();

    const confirmed = await client.auth.verifyOtp({ type: "email", token_hash: token });
    expect(confirmed.error).toBeNull();
    expect(confirmed.data.session).not.toBeNull();
    expect(await provisionTrustedAdministrator(args, readCode)).toEqual({ status: "denied" });
    expect(readCode).not.toHaveBeenCalled();
    expect((await client.auth.signInWithPassword({ email, password })).error).toBeNull();
    expect(await client.rpc("sign_in_access_state")).toMatchObject({ data: "pending", error: null });
    expect(await client.rpc("current_access_role")).toMatchObject({ data: null, error: null });
  } finally {
    vi.unstubAllEnvs();
    await deleteFixtureUser(run, userId);
  }
}, 60_000);
