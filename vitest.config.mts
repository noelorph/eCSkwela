import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          environment: "node",
          include: ["src/**/*.test.{ts,tsx}", "worker/**/*.test.ts", "tests/{setup,unit}/**/*.test.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "integration",
          environment: "node",
          include: ["tests/{integration,spikes}/**/*.test.ts"],
          exclude: ["tests/integration/document-extraction.test.ts"],
          globalSetup: "./tests/support/hosted-setup.ts",
        },
      },
      {
        extends: true,
        test: {
          name: "document-integration",
          environment: "node",
          include: ["tests/integration/document-extraction.test.ts"],
        },
      },
    ],
  },
});
