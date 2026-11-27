import { execFileSync, spawnSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { MIN_PASSWORD_LENGTH } from "../src/features/accounts/authentication/password/schemas/password.schema.ts";

const demoRef = "mabcyssdrnklhzvizoof";
const testRef = "hoshihrcjuklyyhacktd";
const projects = {
  "eCSkwela demo": demoRef,
  "eCSkwela-test": testRef,
};
const passwordSessionMigration = "supabase/migrations/20261120174351_require_password_authenticated_sessions.sql";
const passwordRecoveryMigration = "supabase/migrations/20261121041442_share_password_recovery.sql";
const schemaQuery = readFileSync(new URL("./check-demo-schema.sql", import.meta.url), "utf8");

const requiredSettings = {
  external_email_enabled: true,
  disable_signup: false,
  mailer_autoconfirm: false,
  mailer_allow_unverified_email_sign_ins: false,
  security_update_password_require_current_password: true,
  password_min_length: MIN_PASSWORD_LENGTH,
};

async function managementJson(ref, path, token, label, query) {
  const response = await fetch(`https://api.supabase.com/v1/projects/${ref}/${path}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      ...(query === undefined ? {} : { "Content-Type": "application/json" }),
    },
    method: query === undefined ? "GET" : "POST",
    body: query === undefined ? undefined : JSON.stringify({ query }),
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  }).catch(() => {
    throw new Error(`Could not reach ${label.toLowerCase()} for ${ref}.`);
  });
  if (!response.ok) throw new Error(`${label} returned HTTP ${response.status} for ${ref}.`);
  return response.json().catch(() => {
    throw new Error(`${label} returned invalid JSON for ${ref}.`);
  });
}

async function checkAuthSettings(ref, token) {
  // The response can include provider secrets. Report only the policy fields that need attention.
  const settings = await managementJson(ref, "config/auth", token, "Auth configuration");
  const mismatches = Object.entries(requiredSettings)
    .filter(([key, expected]) => settings?.[key] !== expected)
    .map(([key, expected]) => `${key} must be ${expected}`);
  if (mismatches.length) throw new Error(mismatches.join(", "));
  return settings;
}

function git(...args) {
  return execFileSync("git", ["--no-optional-locks", ...args], { encoding: "utf8" }).trim();
}

function releaseMigrations(sha) {
  if (!/^[0-9a-f]{40}$/.test(sha) || git("rev-parse", "HEAD") !== sha ||
    git("status", "--porcelain", "--untracked-files=all") ||
    git("status", "--porcelain", "--ignored", "--", "supabase/migrations", "supabase/config.toml")) {
    throw new Error("Release checks require a clean checkout of the exact release commit.");
  }
  const paths = git("ls-tree", "-r", "--name-only", sha, "--", "supabase/migrations").split("\n");
  if (!paths.includes(passwordSessionMigration)) {
    throw new Error("The password-session migration is missing from the release commit.");
  }
  if (!paths.includes(passwordRecoveryMigration)) {
    throw new Error("The password-recovery migration is missing from the release commit.");
  }
  const versions = paths.filter((path) => path.endsWith(".sql")).map((path) => {
    const match = /^supabase\/migrations\/(\d{14})_[a-z0-9_]+\.sql$/.exec(path);
    if (!match) throw new Error("The release contains an invalid migration filename.");
    return match[1];
  }).sort();
  if (new Set(versions).size !== versions.length) throw new Error("The release contains duplicate migration versions.");
  return versions;
}

function checkCallbackTemplates(settings, origin) {
  const siteUrl = URL.parse(settings.site_url ?? "");
  if (siteUrl?.origin !== origin || siteUrl.href !== `${origin}/`) {
    throw new Error("Demo Supabase Auth Site URL must match APP_ORIGIN.");
  }
  for (const [template, path, type] of [
    ["confirmation", "/auth/confirm", /^(?:email|signup)$/],
    ["recovery", "/auth/recovery", /^recovery$/],
  ]) {
    const content = settings[`mailer_templates_${template}_content`];
    // Check quoted anchors in the hosted template and substitute only the variables these flows use.
    const html = typeof content === "string" ? content.replace(/<!--[\s\S]*?-->/g, "") : "";
    const links = [...html.matchAll(/<a\b[^<>]*>/gi)];
    const matchesCallback = links.some(([anchor]) => {
      const attributes = [...anchor.slice(2, -1).matchAll(/\s+([^\s="'<>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|[^\s<>]+))?/g)];
      const [, , doubleQuoted, singleQuoted] = attributes.find(([, name]) => name.toLowerCase() === "href") ?? [];
      const href = doubleQuoted ?? singleQuoted ?? "";
      const token = "a".repeat(56);
      if (!/\{\{\s*\.TokenHash\s*\}\}/.test(href)) return false;
      const rendered = href.replace(/\{\{\s*\.SiteURL\s*\}\}/g, settings.site_url)
        .replace(/\{\{\s*\.TokenHash\s*\}\}/g, token).replace(/&amp;/gi, "&");
      const url = URL.parse(rendered);
      if (!url || url.origin !== origin || url.pathname !== path || url.username || url.password || url.hash) return false;
      const types = url.searchParams.getAll("type");
      const hashes = url.searchParams.getAll("token_hash");
      return types.length === 1 && type.test(types[0]) && hashes.length === 1 && hashes[0] === token;
    });
    if (!matchesCallback) throw new Error(`Demo Supabase Auth ${template} template must link to ${path} on APP_ORIGIN.`);
  }
}

async function readMigrationHistory(ref, token, versions) {
  const history = await managementJson(ref, "database/migrations", token, "Migration history");
  if (!Array.isArray(history) || !history.every((row) => typeof row?.version === "string" && /^\d{14}$/.test(row.version))) {
    throw new Error(`Migration history returned an unexpected response for ${ref}.`);
  }
  const applied = history.map((row) => row.version).sort();
  if (applied.some((version, index) => version !== versions[index])) {
    throw new Error(`Migration history for ${ref} diverges from the release commit.`);
  }
  return versions.slice(applied.length);
}

function applyDemoMigrations(token, env) {
  if (!token?.trim()) throw new Error("Set ECSKWELA_DEMO_MIGRATION_ACCESS_TOKEN to apply pending demo migrations.");
  const args = ["db", "push", `--remote=${demoRef}`, "--skip-vault"];
  const cliEnv = { PATH: env.PATH, HOME: env.HOME, CI: "true", DO_NOT_TRACK: "1", SUPABASE_ACCESS_TOKEN: token };
  for (const [flag, label] of [["--dry-run", "dry run"], ["--yes", "push"]]) {
    const result = spawnSync("supabase", [...args, flag], { env: cliEnv, stdio: "inherit", timeout: 180_000 });
    if (result.error || result.status !== 0) throw new Error(`Demo migration ${label} failed. See the CLI output.`);
  }
}

async function checkDemoSchema(token) {
  const rows = await managementJson(demoRef, "database/query/read-only", token, "Demo schema query", schemaQuery);
  if (!Array.isArray(rows) || !rows.length || rows.some((row) =>
    typeof row?.passed !== "boolean" || typeof row.check_name !== "string" || !/^[a-z_.() ]+$/.test(row.check_name))) {
    throw new Error("Demo schema query returned an unexpected response.");
  }
  const failed = rows.filter((row) => !row.passed).map((row) => row.check_name);
  if (failed.length) throw new Error(`Demo schema checks failed for ${failed.join(", ")}.`);
}

function runTests(env, script, ...files) {
  const tests = spawnSync(process.execPath, ["--run", script, "--", ...files], { env, stdio: "inherit" });
  return !tests.error && tests.status === 0;
}

/**
 * @param {Record<string, string | undefined>} [env]
 * @param {boolean} [applyMigrations]
 */
export async function runAuthReleaseGate(env = process.env, applyMigrations = false) {
  const {
    APP_ORIGIN: origin, SUPABASE_ACCESS_TOKEN: token, ECSKWELA_DEMO_MIGRATION_ACCESS_TOKEN: migrationToken,
    GITHUB_STEP_SUMMARY: summaryPath, ...testEnvironment
  } = env;
  const report = [
    "## Demo Auth release gate",
    "",
    `- Started (UTC): ${new Date().toISOString()}`,
    `- Node.js: ${process.version}`,
    `- Command: \`npm run release:auth${applyMigrations ? " -- --apply-demo-migrations" : ""}\``,
    `- Schema target: eCSkwela demo (${demoRef})`,
  ];
  const record = (result) => {
    console.log(result);
    report.push(`- ${result}`);
  };
  let callbackResult = "not run";
  let integrationResult = "not run";
  try {
    if (!token?.trim()) {
      for (const [name, ref] of Object.entries(projects)) {
        report.push(`- ${name} (${ref}) unverified. SUPABASE_ACCESS_TOKEN is missing.`);
      }
      throw new Error("Set SUPABASE_ACCESS_TOKEN with read access to Auth settings, migration history, and the demo database.");
    }

    const sha = env.GITHUB_SHA ?? git("rev-parse", "HEAD");
    if (/^[0-9a-f]{40}$/.test(sha)) record(`Commit: ${sha}`);
    const versions = releaseMigrations(sha);
    const url = URL.parse(origin ?? "");
    if (url?.protocol !== "https:" || url.origin !== origin) {
      throw new Error("Set APP_ORIGIN to the exact HTTPS demo origin, with no trailing slash or path.");
    }

    const targets = Object.entries(projects);
    const checks = await Promise.allSettled(targets.map(([, ref]) => checkAuthSettings(ref, token)));
    let demoAuth;
    for (const [index, check] of checks.entries()) {
      const [name, ref] = targets[index];
      if (check.status === "fulfilled") {
        record(`${name} (${ref}) passed all six Auth settings.`);
        if (ref === demoRef) demoAuth = check.value;
      } else {
        record(`${name} (${ref}) failed. ${check.reason.message}`);
      }
    }
    if (checks.some((check) => check.status === "rejected")) throw new Error("Hosted Auth policy verification failed.");
    checkCallbackTemplates(demoAuth, origin);
    record(`Demo Auth Site URL and both callback templates match ${origin}.`);

    const missingTestSettings = [
      "NEXT_PUBLIC_SUPABASE_URL",
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
      "ECSKWELA_TEST_READINESS",
      "SUPABASE_SERVICE_ROLE_KEY",
      "ECSKWELA_TEST_PROVISIONING_OPERATOR_TOKEN",
    ].filter((key) => !testEnvironment[key]?.trim());
    if (missingTestSettings.length) throw new Error(`Missing hosted test settings: ${missingTestSettings.join(", ")}`);

    const testPending = await readMigrationHistory(testRef, token, versions);
    if (testPending.length) throw new Error(`eCSkwela-test is missing release migrations: ${testPending.join(", ")}.`);

    const callbackPassed = runTests({ ...testEnvironment, APP_ORIGIN: origin }, "test:unit", "confirmation-route.test.ts");
    callbackResult = callbackPassed ? "passed" : "failed";
    if (!callbackPassed) throw new Error("Callback route checks failed. See the test step log.");

    const integrationPassed = runTests(testEnvironment, "test:integration",
      "account-session", "password-recovery", "email-delivery", "foundation-schema");
    integrationResult = integrationPassed ? "passed" : "failed";
    if (!integrationPassed) throw new Error("Hosted Auth integration checks failed. See the test step log.");

    let demoPending = await readMigrationHistory(demoRef, token, versions);
    if (demoPending.length && applyMigrations) {
      releaseMigrations(sha);
      record(`Applying pending demo migrations: ${demoPending.join(", ")}.`);
      applyDemoMigrations(migrationToken, env);
      demoPending = await readMigrationHistory(demoRef, token, versions);
    }
    if (demoPending.length) throw new Error(`Demo is missing release migrations: ${demoPending.join(", ")}.`);
    record(`Demo migration history matches all ${versions.length} release migrations through ${versions.at(-1)}.`);
    await checkDemoSchema(token);
    record("Demo foundation and recovery tables, row-level security, session and recovery functions, and confirmation trigger passed.");
    report.push("- Promote only a staged Vercel production deployment whose full Git commit SHA matches the commit above.");
    return 0;
  } catch (error) {
    const failure = `Auth release gate failed. ${error.message}`;
    console.error(failure);
    report.push(`- ${failure}`);
    return 1;
  } finally {
    report.push(`- Release callback route tests: ${callbackResult}.`);
    report.push(`- eCSkwela-test integration (account session, recovery, email confirmation, and foundation schema): ${integrationResult}.`, "");
    if (summaryPath) appendFileSync(summaryPath, report.join("\n"));
  }
}

if (import.meta.main) {
  process.exitCode = await runAuthReleaseGate(process.env, process.argv.includes("--apply-demo-migrations"));
}
