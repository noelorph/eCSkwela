import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { runAuthReleaseGate } from "../../scripts/check-release-auth.mjs";

const { git, spawn } = vi.hoisted(() => ({ git: vi.fn(), spawn: vi.fn() }));
vi.mock("node:child_process", () => ({ execFileSync: git, spawnSync: spawn }));

const commit = "a".repeat(40);
const origin = "https://demo.example.test";
const demo = "mabcyssdrnklhzvizoof";
const testProject = "hoshihrcjuklyyhacktd";
const migrations = [
  "supabase/migrations/20261119035003_foundation_access.sql",
  "supabase/migrations/20261120174351_require_password_authenticated_sessions.sql",
  "supabase/migrations/20261121041442_share_password_recovery.sql",
];
const history = [{ version: "20261119035003" }, { version: "20261120174351" }, { version: "20261121041442" }];
const recoveryChecks = [
  "private.password_recoveries",
  "public.store_password_recovery()",
  "public.read_password_recovery()",
  "public.claim_password_recovery()",
];
const schemaChecks = ["public.profiles", ...recoveryChecks].map((check_name) => ({ check_name, passed: true }));
const baseUrl = "https://api.supabase.com/v1/projects";
const demoHistoryUrl = `${baseUrl}/${demo}/database/migrations`;
const schemaUrl = `${baseUrl}/${demo}/database/query/read-only`;
const validSettings = {
  external_email_enabled: true,
  disable_signup: false,
  mailer_autoconfirm: false,
  mailer_allow_unverified_email_sign_ins: false,
  security_update_password_require_current_password: true,
  password_min_length: 15,
  site_url: origin,
  mailer_templates_confirmation_content: '<a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&amp;type=signup">Confirm</a>',
  mailer_templates_recovery_content: `<a class="button" href='${origin}/auth/recovery?type=recovery&token_hash={{.TokenHash}}'>Recover</a>`,
};

const fixtureEnvironment = {
  GITHUB_SHA: commit,
  APP_ORIGIN: origin,
  SUPABASE_ACCESS_TOKEN: "mock-management-token",
  ECSKWELA_DEMO_MIGRATION_ACCESS_TOKEN: "mock-demo-migration-token",
  NEXT_PUBLIC_SUPABASE_URL: `https://${testProject}.supabase.co`,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "mock-publishable-key",
  SUPABASE_SERVICE_ROLE_KEY: "mock-service-role-key",
  ECSKWELA_TEST_READINESS: "mock-readiness",
  ECSKWELA_TEST_PROVISIONING_OPERATOR_TOKEN: "mock-operator-token",
};

const request = vi.fn();
const endpoints = new Map<string, unknown>();
let summaryDirectory: string;
let summaryPath: string;

function run(overrides: Record<string, string | undefined> = {}, applyMigrations = false) {
  return runAuthReleaseGate({ ...fixtureEnvironment, GITHUB_STEP_SUMMARY: summaryPath, ...overrides }, applyMigrations);
}

function summary() {
  return readFileSync(summaryPath, "utf8");
}

beforeEach(() => {
  summaryDirectory = mkdtempSync(join(tmpdir(), "ecskwela-auth-release-"));
  summaryPath = join(summaryDirectory, "summary.md");
  endpoints.clear();
  for (const project of [demo, testProject]) {
    endpoints.set(`${baseUrl}/${project}/config/auth`, validSettings);
    endpoints.set(`${baseUrl}/${project}/database/migrations`, history);
  }
  endpoints.set(schemaUrl, schemaChecks);
  request.mockReset().mockImplementation(async (url: string) => {
    const body = endpoints.get(url);
    if (body === undefined) throw new Error("Unexpected Management API request");
    return body instanceof Response ? body : Response.json(body);
  });
  git.mockReset().mockImplementation((_, [, command]) => ({
    "rev-parse": commit,
    "status": "",
    "ls-tree": migrations.join("\n"),
  })[command as string]);
  spawn.mockReset().mockReturnValue({ status: 0 });
  vi.stubGlobal("fetch", request);
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  rmSync(summaryDirectory, { recursive: true, force: true });
});

describe("FR-AUTH-01 and FR-AUTH-05 demo release gate", () => {
  test("verifies the release checkout, both Auth targets, HTTPS callbacks, and live demo schema", async () => {
    expect(await run()).toBe(0);
    expect(git).toHaveBeenCalledWith("git",
      ["--no-optional-locks", "ls-tree", "-r", "--name-only", commit, "--", "supabase/migrations"],
      { encoding: "utf8" });
    expect(request.mock.calls.map(([url]) => url)).toEqual([
      `${baseUrl}/${demo}/config/auth`, `${baseUrl}/${testProject}/config/auth`,
      `${baseUrl}/${testProject}/database/migrations`, demoHistoryUrl, schemaUrl,
    ]);
    const [, queryRequest] = request.mock.calls.at(-1) ?? [];
    expect(queryRequest.method).toBe("POST");
    const { query } = JSON.parse(queryRequest.body);
    expect(query).toContain("('private', 'audit_events')");
    for (const check of recoveryChecks) {
      const [schema, name] = check.replace("()", "").split(".");
      expect(query).toContain(`('${schema}', '${name}'`);
    }

    expect(spawn.mock.calls.map(([, args]) => args)).toEqual([
      ["--run", "test:unit", "--", "confirmation-route.test.ts"],
      ["--run", "test:integration", "--", "account-session", "password-recovery", "email-delivery", "foundation-schema"],
    ]);
    expect(spawn.mock.calls[0][2].env.APP_ORIGIN).toBe(origin);
    expect(spawn.mock.calls[1][2].env.NEXT_PUBLIC_SUPABASE_URL).toBe(fixtureEnvironment.NEXT_PUBLIC_SUPABASE_URL);
    for (const [, , { env }] of spawn.mock.calls) {
      expect(env).not.toHaveProperty("SUPABASE_ACCESS_TOKEN");
      expect(env).not.toHaveProperty("ECSKWELA_DEMO_MIGRATION_ACCESS_TOKEN");
    }

    expect(summary()).toContain(commit);
    expect(summary()).toContain("Demo foundation and recovery tables, row-level security, session and recovery functions, and confirmation trigger passed.");
    expect(summary()).toContain("full Git commit SHA matches the commit above");
    expect(summary()).toContain("foundation schema): passed");
    expect(summary()).not.toContain(fixtureEnvironment.SUPABASE_ACCESS_TOKEN);
  });

  test("blocks without a Management API token", async () => {
    expect(await run({ SUPABASE_ACCESS_TOKEN: undefined })).toBe(1);
    expect(request).not.toHaveBeenCalled();
    expect(spawn).not.toHaveBeenCalled();
    expect(summary()).toContain("SUPABASE_ACCESS_TOKEN is missing");
  });

  test.each([undefined, "http://localhost:3000", `${origin}/`, `${origin}/auth/confirm`, "https://user@demo.example.test"])(
    "blocks a missing or noncanonical HTTPS origin (%s)", async (APP_ORIGIN) => {
      expect(await run({ APP_ORIGIN })).toBe(1);
      expect(request).not.toHaveBeenCalled();
      expect(summary()).toContain("Set APP_ORIGIN to the exact HTTPS demo origin");
    },
  );

  test("blocks when the checked-out commit differs from the release SHA", async () => {
    git.mockReturnValueOnce("b".repeat(40));
    expect(await run()).toBe(1);
    expect(request).not.toHaveBeenCalled();
    expect(summary()).toContain("clean checkout of the exact release commit");
  });

  test("blocks when the password-session migration is outside the release commit", async () => {
    git.mockImplementation((_, [, command]) => command === "rev-parse" ? commit :
      command === "ls-tree" ? migrations[0] : "");
    expect(await run()).toBe(1);
    expect(request).not.toHaveBeenCalled();
    expect(summary()).toContain("password-session migration is missing");
  });

  test("blocks when the password-recovery migration is outside the release commit", async () => {
    git.mockImplementation((_, [, command]) => command === "rev-parse" ? commit :
      command === "ls-tree" ? migrations.slice(0, 2).join("\n") : "");
    expect(await run()).toBe(1);
    expect(request).not.toHaveBeenCalled();
    expect(summary()).toContain("password-recovery migration is missing");
  });

  test("reports mismatched Auth policy and a separate HTTP failure without disclosing upstream fields", async () => {
    endpoints.set(`${baseUrl}/${demo}/config/auth`, {
      ...validSettings, mailer_allow_unverified_email_sign_ins: undefined, smtp_pass: "upstream-secret",
    });
    endpoints.set(`${baseUrl}/${testProject}/config/auth`, new Response("upstream-secret", { status: 403 }));
    expect(await run()).toBe(1);
    expect(spawn).not.toHaveBeenCalled();
    expect(summary()).toContain("mailer_allow_unverified_email_sign_ins must be false");
    expect(summary()).toContain(`eCSkwela-test (${testProject}) failed. Auth configuration returned HTTP 403`);
    expect(summary()).not.toContain("upstream-secret");
  });

  test.each([
    ["site_url", "http://localhost:3000", "Site URL must match APP_ORIGIN"],
    ["mailer_templates_confirmation_content", '<a href="{{ .ConfirmationURL }}">Confirm</a>', "confirmation template"],
    ["mailer_templates_confirmation_content", '<!-- <a href="{{ .SiteURL }}/auth/confirm?type=email&token_hash={{ .TokenHash }}"> -->', "confirmation template"],
    ["mailer_templates_recovery_content", '<a href="https://other.example.test/auth/recovery?type=recovery&token_hash={{ .TokenHash }}">', "recovery template"],
    ["mailer_templates_recovery_content", '<a data-href="{{ .SiteURL }}/auth/recovery?type=recovery&token_hash={{ .TokenHash }}">', "recovery template"],
  ])("blocks mismatched demo callback settings in %s", async (field, value, error) => {
    endpoints.set(`${baseUrl}/${demo}/config/auth`, { ...validSettings, [field]: value });
    expect(await run()).toBe(1);
    expect(spawn).not.toHaveBeenCalled();
    expect(summary()).toContain(error);
  });

  test("blocks both migration and packaging if test migration history diverges", async () => {
    endpoints.set(`${baseUrl}/${testProject}/database/migrations`, [history[1]]);
    expect(await run({}, true)).toBe(1);
    expect(spawn).not.toHaveBeenCalled();
    expect(summary()).toContain(`Migration history for ${testProject} diverges`);
  });

  test("blocks before starting fixtures when the test operator session is missing", async () => {
    expect(await run({ ECSKWELA_TEST_PROVISIONING_OPERATOR_TOKEN: "" })).toBe(1);
    expect(spawn).not.toHaveBeenCalled();
    expect(summary()).toContain("Missing hosted test settings: ECSKWELA_TEST_PROVISIONING_OPERATOR_TOKEN");
  });

  test("blocks demo writes when the hosted integration checks fail", async () => {
    spawn.mockReturnValueOnce({ status: 0 }).mockReturnValueOnce({ status: 1 });
    expect(await run({}, true)).toBe(1);
    expect(spawn).toHaveBeenCalledTimes(2);
    expect(summary()).toContain("foundation schema): failed");
  });

  test("blocks a demo database with missing release migrations in verification mode", async () => {
    endpoints.set(demoHistoryUrl, []);
    expect(await run()).toBe(1);
    expect(spawn).toHaveBeenCalledTimes(2);
    expect(summary()).toContain("Demo is missing release migrations: 20261119035003, 20261120174351, 20261121041442");
  });

  test("blocks a demo database with missing application tables even if migration history matches", async () => {
    endpoints.set(schemaUrl, [{ check_name: "public.profiles", passed: false }]);
    expect(await run()).toBe(1);
    expect(summary()).toContain("Demo schema checks failed for public.profiles");
  });

  test.each([
    ["missing recovery table", "private.password_recoveries"],
    ["missing recovery signature", "public.store_password_recovery()"],
    ["incorrect recovery grants", "public.read_password_recovery()"],
  ])("fails the gate with %s even if migration history matches", async (_, failedCheck) => {
    endpoints.set(schemaUrl, schemaChecks.map((row) => ({ ...row, passed: row.check_name !== failedCheck })));
    expect(await run({}, true)).toBe(1);
    expect(request.mock.calls.at(-1)?.[0]).toBe(schemaUrl);
    expect(spawn).toHaveBeenCalledTimes(2);
    expect(summary()).toContain("Demo migration history matches all");
    expect(summary()).toContain(`Demo schema checks failed for ${failedCheck}.`);
    expect(summary()).not.toContain("Promote only a staged Vercel production deployment");
  });

  test("dry-runs pending migrations against demo, pushes, then rechecks history and live schema", async () => {
    endpoints.set(demoHistoryUrl, []);
    spawn.mockImplementation((command, args) => {
      if (command === "supabase" && args.includes("--yes")) endpoints.set(demoHistoryUrl, history);
      return { status: 0 };
    });
    expect(await run({}, true)).toBe(0);
    const args = ["db", "push", `--remote=${demo}`, "--skip-vault"];
    expect(spawn.mock.calls.slice(2).map(([command, params]) => [command, params]))
      .toEqual([["supabase", [...args, "--dry-run"]], ["supabase", [...args, "--yes"]]]);
    expect(spawn.mock.calls[2][2].env.SUPABASE_ACCESS_TOKEN).toBe(fixtureEnvironment.ECSKWELA_DEMO_MIGRATION_ACCESS_TOKEN);
    expect(request.mock.calls.slice(-3).map(([url]) => url)).toEqual([demoHistoryUrl, demoHistoryUrl, schemaUrl]);
  });

  test("stops after a failed dry run", async () => {
    endpoints.set(demoHistoryUrl, []);
    spawn.mockImplementation((command) => ({ status: command === "supabase" ? 1 : 0 }));
    expect(await run({}, true)).toBe(1);
    expect(spawn).toHaveBeenCalledTimes(3);
    expect(summary()).toContain("Demo migration dry run failed");
  });
});
