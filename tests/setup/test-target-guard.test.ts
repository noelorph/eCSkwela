import { expect, test } from "vitest";
import {
  assertHostedTestProject,
  createFixtureRunId,
  isRunOwnedFixture,
} from "../support/hosted-project";

const testOrigin = "https://hoshihrcjuklyyhacktd.supabase.co";

test("OI-022 accepts only the canonical hosted test project origin", () => {
  expect(assertHostedTestProject(testOrigin)).toBe(testOrigin);
  expect(assertHostedTestProject(`${testOrigin}/`)).toBe(testOrigin);
});

test.each([
  undefined,
  "",
  "not a URL",
  "http://127.0.0.1:54321",
  "https://another-project.supabase.co",
  "http://hoshihrcjuklyyhacktd.supabase.co",
  `https://user@hoshihrcjuklyyhacktd.supabase.co`,
  `${testOrigin}.example.org`,
  `${testOrigin}:444`,
  `${testOrigin}/auth/v1`,
  `${testOrigin}?project=other`,
  `${testOrigin}#fragment`,
])("OI-022 refuses the unsafe test target %s", (url) => {
  expect(() => assertHostedTestProject(url)).toThrow(
    "Hosted tests require https://hoshihrcjuklyyhacktd.supabase.co",
  );
});

test("OI-022 cleanup accepts fixture labels from only the active run", () => {
  const runId = createFixtureRunId();
  const otherRunId = createFixtureRunId();

  expect(isRunOwnedFixture(runId, `${runId}-student`)).toBe(true);
  expect(isRunOwnedFixture(runId, `${otherRunId}-student`)).toBe(false);
  expect(isRunOwnedFixture(runId, `${runId}0-student`)).toBe(false);
  expect(isRunOwnedFixture(runId, `${runId}-`)).toBe(false);
  expect(isRunOwnedFixture("", "-student")).toBe(false);
});
