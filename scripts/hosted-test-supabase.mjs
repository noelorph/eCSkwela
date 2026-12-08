#!/usr/bin/env node
import { spawnSync } from "node:child_process";

const project = "hoshihrcjuklyyhacktd";
const origin = `https://${project}.supabase.co`;
const appUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const databaseUrl = process.env.ECSKWELA_TEST_DATABASE_URL ?? "";
const database = URL.parse(databaseUrl);
const isTestDatabase = database &&
  (database.protocol === "postgres:" || database.protocol === "postgresql:") &&
  (database.hostname === `db.${project}.supabase.co` ||
    (database.hostname.endsWith(".pooler.supabase.com") && database.username.endsWith(`.${project}`)));

const [group, command, remote, mode, ...args] = process.argv.slice(2);
const sql = args.at(-1);
const format = args.slice(0, -1);
const validFormat = format.length === 0 ||
  (format.length === 2 && format[0] === "--output-format" && format[1] === "json");
if ((appUrl !== origin && appUrl !== `${origin}/`) || !isTestDatabase || !database.password ||
    group !== "db" || command !== "query" || remote !== `--remote=${project}` ||
    (mode !== "--read-only" && mode !== "--yes") || !validFormat || !sql?.trim() || sql.startsWith("-")) {
  console.error("Hosted SQL requires an explicit eCSkwela-test query and test database URL.");
  process.exit(1);
}

const result = spawnSync("supabase", [group, command, `--remote=${databaseUrl}`, mode, ...format, sql], {
  encoding: "utf8",
  env: { ...process.env, DO_NOT_TRACK: "1" },
  timeout: 25_000,
});
if (result.error || result.signal) {
  console.error(`Hosted SQL CLI did not exit normally (${result.error?.code ?? result.signal}).`);
  process.exit(1);
}

const secrets = [databaseUrl, database.password, decodeURIComponent(database.password)];
function redact(output) {
  return secrets.reduce((safe, secret) => safe.replaceAll(secret, "[redacted]"), output);
}

process.stdout.write(redact(result.stdout));
process.stderr.write(redact(result.stderr));
process.exitCode = result.status ?? 1;
