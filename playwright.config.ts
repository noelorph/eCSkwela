import { join } from "node:path";
import { defineConfig } from "@playwright/test";
import { assertHostedTestConfiguration } from "./tests/support/hosted-project";

assertHostedTestConfiguration();

const baseURL = "http://127.0.0.1:3100";

export default defineConfig({
  testDir: "./tests/e2e",
  globalSetup: "./tests/support/hosted-setup.ts",
  outputDir: join("node_modules", ".cache", "playwright-results"),
  workers: 1,
  use: {
    baseURL,
    browserName: "chromium",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  webServer: {
    command: "npm run build && npm run start -- --hostname 127.0.0.1 --port 3100",
    env: { SUPABASE_SERVICE_ROLE_KEY: "" },
    url: baseURL,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
