import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { runAuthReleaseGate } from "../../scripts/check-release-auth.mjs";

const spawnTests = vi.hoisted(() => vi.fn());
vi.mock("node:child_process", () => ({ spawnSync: spawnTests }));

const validSettings = {
  external_email_enabled: true,
  disable_signup: false,
  mailer_autoconfirm: false,
  mailer_allow_unverified_email_sign_ins: false,
  security_update_password_require_current_password: true,
  password_min_length: 15,
};

const fixtureEnvironment = {
  SUPABASE_ACCESS_TOKEN: "mock-management-token",
  NEXT_PUBLIC_SUPABASE_URL: "https://hoshihrcjuklyyhacktd.supabase.co",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "mock-publishable-key",
  SUPABASE_SERVICE_ROLE_KEY: "mock-service-role-key",
  ECSKWELA_TEST_READINESS: "mock-readiness",
  ECSKWELA_TEST_PROVISIONING_OPERATOR_TOKEN: "mock-operator-token",
};

let summaryDirectory: string;
let summaryPath: string;
const fetchSettings = vi.fn();

beforeEach(() => {
  summaryDirectory = mkdtempSync(join(tmpdir(), "ecskwela-auth-release-"));
  summaryPath = join(summaryDirectory, "summary.md");
  fetchSettings.mockReset().mockImplementation(async () => Response.json(validSettings));
  spawnTests.mockReset().mockReturnValue({ status: 0 });
  vi.stubGlobal("fetch", fetchSettings);
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  rmSync(summaryDirectory, { recursive: true, force: true });
});

describe("FR-AUTH-01 and FR-AUTH-05 demo Auth release gate", () => {
  test("verifies both hosted targets, passes fixture credentials to the suite, and records the result", async () => {
    const commit = "a".repeat(40);
    expect(await runAuthReleaseGate({
      ...fixtureEnvironment,
      GITHUB_SHA: commit,
      GITHUB_STEP_SUMMARY: summaryPath,
    })).toBe(0);

    expect(fetchSettings.mock.calls.map(([url]) => url)).toEqual([
      "https://api.supabase.com/v1/projects/mabcyssdrnklhzvizoof/config/auth",
      "https://api.supabase.com/v1/projects/hoshihrcjuklyyhacktd/config/auth",
    ]);
    expect(spawnTests).toHaveBeenCalledOnce();
    const [, args, { env }] = spawnTests.mock.calls[0];
    expect(args).toEqual(["--run", "test:integration", "--", "account-session", "password-recovery", "email-delivery"]);
    expect(env.NEXT_PUBLIC_SUPABASE_URL).toBe(fixtureEnvironment.NEXT_PUBLIC_SUPABASE_URL);
    expect(env).not.toHaveProperty("SUPABASE_ACCESS_TOKEN");

    const summary = readFileSync(summaryPath, "utf8");
    expect(summary).toContain(commit);
    expect(summary).toContain("eCSkwela demo (mabcyssdrnklhzvizoof) passed all six Auth settings");
    expect(summary).toContain("eCSkwela-test (hoshihrcjuklyyhacktd) passed all six Auth settings");
    expect(summary).toContain("email confirmation): passed");
    expect(summary).not.toContain(fixtureEnvironment.SUPABASE_ACCESS_TOKEN);
  });

  test("blocks the release without a Management API token", async () => {
    expect(await runAuthReleaseGate({ GITHUB_STEP_SUMMARY: summaryPath })).toBe(1);
    expect(fetchSettings).not.toHaveBeenCalled();
    expect(spawnTests).not.toHaveBeenCalled();
    expect(readFileSync(summaryPath, "utf8")).toContain("SUPABASE_ACCESS_TOKEN is missing");
  });

  test("reports a policy mismatch and a separate HTTP failure without disclosing upstream fields", async () => {
    fetchSettings
      .mockResolvedValueOnce(Response.json({
        ...validSettings,
        mailer_allow_unverified_email_sign_ins: undefined,
        security_update_password_require_current_password: false,
        smtp_pass: "upstream-secret",
      }))
      .mockResolvedValueOnce(new Response("upstream-secret", { status: 403 }));

    expect(await runAuthReleaseGate({ ...fixtureEnvironment, GITHUB_STEP_SUMMARY: summaryPath })).toBe(1);
    expect(spawnTests).not.toHaveBeenCalled();
    const summary = readFileSync(summaryPath, "utf8");
    expect(summary).toContain("security_update_password_require_current_password must be true");
    expect(summary).toContain("mailer_allow_unverified_email_sign_ins must be false");
    expect(summary).toContain("eCSkwela-test (hoshihrcjuklyyhacktd) failed. Auth configuration returned HTTP 403");
    expect(summary).not.toContain("upstream-secret");
  });

  test("preserves passing policy results when the integration checks fail", async () => {
    spawnTests.mockReturnValueOnce({ status: 1 });
    expect(await runAuthReleaseGate({ ...fixtureEnvironment, GITHUB_STEP_SUMMARY: summaryPath })).toBe(1);
    const summary = readFileSync(summaryPath, "utf8");
    expect(summary.match(/passed all six Auth settings/g)).toHaveLength(2);
    expect(summary).toContain("email confirmation): failed");
  });

  test("blocks before starting fixtures when the test operator session is missing", async () => {
    expect(await runAuthReleaseGate({
      ...fixtureEnvironment,
      ECSKWELA_TEST_PROVISIONING_OPERATOR_TOKEN: "",
      GITHUB_STEP_SUMMARY: summaryPath,
    })).toBe(1);
    expect(fetchSettings).toHaveBeenCalledTimes(2);
    expect(spawnTests).not.toHaveBeenCalled();
    expect(readFileSync(summaryPath, "utf8")).toContain("Missing hosted test settings: ECSKWELA_TEST_PROVISIONING_OPERATOR_TOKEN");
  });
});
