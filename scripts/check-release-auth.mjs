import { spawnSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { MIN_PASSWORD_LENGTH } from "../src/lib/validation/password.ts";

const projects = {
  "eCSkwela demo": "mabcyssdrnklhzvizoof",
  "eCSkwela-test": "hoshihrcjuklyyhacktd",
};

const requiredSettings = {
  external_email_enabled: true,
  disable_signup: false,
  mailer_autoconfirm: false,
  mailer_allow_unverified_email_sign_ins: false,
  security_update_password_require_current_password: true,
  password_min_length: MIN_PASSWORD_LENGTH,
};

async function checkAuthSettings(name, ref, token) {
  const response = await fetch(`https://api.supabase.com/v1/projects/${ref}/config/auth`, {
    headers: { Authorization: `Bearer ${token}` },
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  }).catch(() => {
    throw new Error("Could not reach the Auth configuration endpoint.");
  });
  if (!response.ok) throw new Error(`Auth configuration returned HTTP ${response.status}.`);

  // The response can include provider secrets. Report only the policy fields that need attention.
  const settings = await response.json().catch(() => {
    throw new Error("Auth configuration returned invalid JSON.");
  });
  const mismatches = Object.entries(requiredSettings)
    .filter(([key, expected]) => settings?.[key] !== expected)
    .map(([key, expected]) => `${key} must be ${expected}`);
  if (mismatches.length) throw new Error(mismatches.join(", "));
  return `${name} (${ref}) passed all six Auth settings.`;
}

/** @param {Record<string, string | undefined>} [env] */
export async function runAuthReleaseGate(env = process.env) {
  const { SUPABASE_ACCESS_TOKEN: token, GITHUB_STEP_SUMMARY: summaryPath, ...testEnvironment } = env;
  const report = [
    "## Demo Auth release gate",
    "",
    `- Commit: ${env.GITHUB_SHA ?? "local run"}`,
    `- Started (UTC): ${new Date().toISOString()}`,
    `- Node.js: ${process.version}`,
    "- Command: `npm run release:auth`",
  ];
  let integrationResult = "not run";
  try {
    if (!token?.trim()) {
      for (const [name, ref] of Object.entries(projects)) {
        report.push(`- ${name} (${ref}) unverified. SUPABASE_ACCESS_TOKEN is missing.`);
      }
      throw new Error("Set SUPABASE_ACCESS_TOKEN with read access to Auth settings for both projects.");
    }

    const targets = Object.entries(projects);
    const checks = await Promise.allSettled(targets.map(([name, ref]) => checkAuthSettings(name, ref, token)));
    for (const [index, check] of checks.entries()) {
      const [name, ref] = targets[index];
      const result = check.status === "fulfilled"
        ? check.value
        : `${name} (${ref}) failed. ${check.reason.message}`;
      report.push(`- ${result}`);
      console.log(result);
    }
    if (checks.some((check) => check.status === "rejected")) throw new Error("Hosted Auth policy verification failed.");

    const missingTestSettings = [
      "NEXT_PUBLIC_SUPABASE_URL",
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
      "ECSKWELA_TEST_READINESS",
      "SUPABASE_SERVICE_ROLE_KEY",
      "ECSKWELA_TEST_PROVISIONING_OPERATOR_TOKEN",
    ].filter((key) => !testEnvironment[key]?.trim());
    if (missingTestSettings.length) throw new Error(`Missing hosted test settings: ${missingTestSettings.join(", ")}`);

    const tests = spawnSync(process.execPath, [
      "--run", "test:integration", "--", "account-session", "password-recovery", "email-delivery",
    ], { env: testEnvironment, stdio: "inherit" });
    integrationResult = tests.status === 0 ? "passed" : "failed";
    if (tests.error || tests.status !== 0) throw new Error("Hosted Auth integration checks failed. See the test step log.");
    return 0;
  } catch (error) {
    const failure = `Auth release gate failed. ${error.message}`;
    console.error(failure);
    report.push(`- ${failure}`);
    return 1;
  } finally {
    report.push(`- eCSkwela-test integration (account session, recovery, and email confirmation): ${integrationResult}.`, "");
    if (summaryPath) appendFileSync(summaryPath, report.join("\n"));
  }
}

if (import.meta.main) process.exitCode = await runAuthReleaseGate();
