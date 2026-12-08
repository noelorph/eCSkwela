import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { z } from "zod";
import { assertHostedTestConfiguration } from "./hosted-project";

const execFileAsync = promisify(execFile);
const connectError = z.object({
  code: z.number().int().positive(),
  signal: z.null(),
  stdout: z.string(),
});
const connectResponse = z.object({ error: z.object({ code: z.literal("DbConnectError") }) });

function failedBeforeSqlExecution(error: unknown): boolean {
  const failure = connectError.safeParse(error);
  if (!failure.success) return false;
  try {
    return connectResponse.safeParse(JSON.parse(failure.data.stdout)).success;
  } catch {
    return false;
  }
}

export async function runHostedTestSql(sql: string, mode: "--read-only" | "--yes"): Promise<string> {
  const { origin } = assertHostedTestConfiguration();
  const project = new URL(origin).hostname.split(".")[0];
  const format = mode === "--read-only" ? ["--output-format", "json"] : [];
  const execute = () => execFileAsync(process.env.ECSKWELA_TEST_SUPABASE_CLI || "supabase",
    ["db", "query", `--remote=${project}`, mode, ...format, sql],
    { env: { ...process.env, DO_NOT_TRACK: "1" }, timeout: 30_000 });

  const { stdout } = await execute().catch((error: unknown) => {
    // A statement may already have run if the CLI timed out or lost its connection after dispatch.
    if (!failedBeforeSqlExecution(error)) throw error;
    return execute();
  });
  return stdout;
}
