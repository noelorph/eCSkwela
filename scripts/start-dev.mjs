import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";

const targets = new Map([
  ["test", { name: "eCSkwela-test", file: ".env.local", ref: "hoshihrcjuklyyhacktd", port: 3101 }],
  ["demo", { name: "eCSkwela demo", file: ".env", ref: "mabcyssdrnklhzvizoof", port: 3000 }],
]);

function startDev(target) {
  const projectRoot = new URL("../", import.meta.url);
  let config;
  try {
    config = parseEnv(readFileSync(new URL(target.file, projectRoot), "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    throw new Error(`Create ${target.file} from .env.example with credentials for ${target.name}.`);
  }

  const supabaseOrigin = `https://${target.ref}.supabase.co`;
  for (const key of ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_URL"]) {
    const value = config[key];
    if (key === "SUPABASE_URL" && !value) continue;
    if (value !== supabaseOrigin && value !== `${supabaseOrigin}/`) {
      throw new Error(`Set ${key} in ${target.file} to ${supabaseOrigin}.`);
    }
  }
  if (!config.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim()) {
    throw new Error(`Set NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in ${target.file} for ${target.name}.`);
  }

  const hostname = "127.0.0.1";
  const appOrigin = `http://${hostname}:${target.port}`;
  // Next.js loads other dotenv files for unset variables, so set each app credential explicitly.
  const env = {
    ...process.env,
    NEXT_PUBLIC_SUPABASE_URL: supabaseOrigin,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: config.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    SUPABASE_URL: supabaseOrigin,
    SUPABASE_SECRET_KEY: config.SUPABASE_SECRET_KEY ?? "",
    PASSWORD_RECOVERY_ENCRYPTION_KEY: config.PASSWORD_RECOVERY_ENCRYPTION_KEY ?? "",
    APP_ORIGIN: config.APP_ORIGIN || appOrigin,
  };

  console.log(`Starting ${target.name} at ${appOrigin} using ${target.file}.`);
  const nextBin = fileURLToPath(new URL("node_modules/next/dist/bin/next", projectRoot));
  const result = spawnSync(process.execPath, [nextBin, "dev", "--hostname", hostname, "--port", String(target.port)], {
    cwd: projectRoot,
    env,
    stdio: "inherit",
  });
  if (result.error) throw result.error;
  return result.status ?? (result.signal === "SIGINT" ? 130 : 1);
}

try {
  const target = targets.get(process.argv[2]);
  if (!target) throw new Error("Use npm run dev:test or npm run dev:demo.");
  process.exitCode = startDev(target);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
