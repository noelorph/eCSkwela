import { defineConfig } from "@playwright/test";

const hostname = "127.0.0.1";
const port = 3102;
const baseURL = `http://${hostname}:${port}`;

export default defineConfig({
  testDir: "./tests/e2e/smoke",
  outputDir: "node_modules/.cache/playwright-smoke-results",
  projects: [{ name: "chromium", use: { browserName: "chromium" } }],
  use: { baseURL, trace: "retain-on-failure" },
  webServer: {
    command: `npm run start -- --hostname ${hostname} --port ${port}`,
    env: {
      // Match the CI build values so the anonymous routes can initialise the client.
      NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:1",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_smoke_placeholder",
    },
    port,
    reuseExistingServer: false,
  },
});
