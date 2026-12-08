import { beforeEach, expect, test, vi } from "vitest";
import hostedSetup from "../support/hosted-setup";
import { runHostedTestSql } from "../support/hosted-test-sql";

const { execute, readiness, configuration } = vi.hoisted(() => ({
  execute: vi.fn(),
  readiness: vi.fn(),
  configuration: vi.fn(),
}));

vi.mock("node:child_process", async (importOriginal) => {
  const original = await importOriginal<typeof import("node:child_process")>();
  const { promisify } = await import("node:util");
  return { ...original, execFile: Object.assign(vi.fn(), { [promisify.custom]: execute }) };
});

vi.mock("../support/hosted-project", () => ({
  assertHostedTestConfiguration: configuration,
  assertHostedTestReadiness: readiness,
}));

function cliError(code: string) {
  return { code: 1, signal: null, stdout: JSON.stringify({ error: { code } }) };
}

beforeEach(() => {
  vi.resetAllMocks();
  configuration.mockReturnValue({ origin: "https://hoshihrcjuklyyhacktd.supabase.co" });
  readiness.mockResolvedValue(undefined);
});

test("OI-022 retries a structured connection failure once", async () => {
  execute.mockRejectedValueOnce(cliError("DbConnectError")).mockResolvedValueOnce({ stdout: "DO" });

  await expect(runHostedTestSql("select 1", "--yes")).resolves.toBe("DO");
  expect(execute).toHaveBeenCalledTimes(2);
  expect(execute.mock.calls[1]).toEqual(execute.mock.calls[0]);
});

test("OI-022 surfaces the second connection failure", async () => {
  const error = cliError("DbConnectError");
  execute.mockRejectedValue(error);

  await expect(runHostedTestSql("select 1", "--yes")).rejects.toBe(error);
  expect(execute).toHaveBeenCalledTimes(2);
});

test.each([
  cliError("DbQueryError"),
  { ...cliError("DbConnectError"), code: null, signal: "SIGTERM" },
])("OI-022 surfaces statement failures and ambiguous timeouts immediately (%j)", async (error) => {
  execute.mockRejectedValue(error);

  await expect(runHostedTestSql("select 1", "--yes")).rejects.toBe(error);
  expect(execute).toHaveBeenCalledTimes(1);
});

test("OI-022 checks hosted readiness before querying the queue", async () => {
  readiness.mockRejectedValue(new Error("Invalid test target"));

  await expect(hostedSetup()).rejects.toThrow("Invalid test target");
  expect(execute).not.toHaveBeenCalled();
});

test("OI-022 reports queued job IDs via a read-only query", async () => {
  const jobId = "79a84853-9966-4a1b-96ba-e8c0dd1657ea";
  execute.mockResolvedValue({ stdout: JSON.stringify({ rows: [{ job_id: jobId, msg_id: "1" }] }) });

  await expect(hostedSetup()).rejects.toThrow(`Queued job IDs: ${jobId}`);
  expect(execute.mock.calls[0][1]).toContain("--read-only");
});
