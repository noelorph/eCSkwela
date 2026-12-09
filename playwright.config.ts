import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { defineConfig } from "@playwright/test";
import { assertHostedTestConfiguration } from "./tests/support/hosted-project";

const { origin, publishableKey } = assertHostedTestConfiguration();
const buildCommand = process.env.ECSKWELA_TEST_BUILD === "webpack" ? "npm run build -- --webpack" : "npm run build";
// Playwright's failure copy prompt can capture Auth setup secrets independently of tracing.
process.env.PLAYWRIGHT_NO_COPY_PROMPT = "1";
if (!process.env.ECSKWELA_TEST_FAILURE_DIR) {
  const failureDirectory = mkdtempSync(join(tmpdir(), "ecskwela-provider-"));
  process.env.ECSKWELA_TEST_FAILURE_DIR = failureDirectory;
  process.once("exit", () => rmSync(failureDirectory, { recursive: true, force: true }));
}

// Live Auth links use the hosted test project's existing localhost Site URL.
const liveEmail = Boolean(process.env.ECSKWELA_SMTP_TEST_EMAIL && process.env.ECSKWELA_SMTP_MAILBOX_SOCKET);
const hostname = liveEmail ? "localhost" : "127.0.0.1";
const port = liveEmail ? 3000 : Number(process.env.ECSKWELA_TEST_PORT ?? 3100);
if (!Number.isInteger(port) || port < 1 || port > 65_535) throw new Error("Choose a valid loopback test port.");
const baseURL = `http://${hostname}:${port}`;
const failurePreloader = pathToFileURL(resolve("tests/support/controlled-provider-failures.mjs")).href;
const webServerOptions = [process.env.NODE_OPTIONS, `--import=${failurePreloader}`].filter(Boolean).join(" ");

export default defineConfig({
  testDir: "./tests/e2e",
  testIgnore: "**/smoke/**",
  globalSetup: "./tests/support/hosted-setup.ts",
  outputDir: join("node_modules", ".cache", "playwright-results"),
  workers: 1,
  projects: [{ name: "chromium", use: { browserName: "chromium" } }],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  webServer: {
    command: `${buildCommand} && npm run start -- --hostname ${hostname} --port ${port}`,
    env: {
      APP_ORIGIN: baseURL,
      NEXT_PUBLIC_SUPABASE_URL: origin,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: publishableKey,
      SUPABASE_URL: origin,
      SUPABASE_PUBLISHABLE_KEY: publishableKey,
      SUPABASE_SECRET_KEY: process.env.ECSKWELA_TEST_APP_SUPABASE_SECRET_KEY ?? "",
      SUPABASE_SERVICE_ROLE_KEY: "",
      ECSKWELA_TEST_DATABASE_URL: "",
      ECSKWELA_TEST_PROVISIONING_OPERATOR_TOKEN: "",
      ECSKWELA_TEST_PROVISIONING_OPERATOR_EMAIL: "",
      ECSKWELA_TEST_PROVISIONING_OPERATOR_PASSWORD: "",
      PASSWORD_RECOVERY_ENCRYPTION_KEY: randomBytes(32).toString("base64url"),
      NODE_OPTIONS: webServerOptions,
    },
    url: baseURL,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
