import { access, stat, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";

type Condition =
  | "sign-out" | "sign-out-verification" | "resend" | "recovery-read"
  | "review-queue" | "review-reason" | "review-decision" | "profile-read"
  | "application-read" | "application-missing" | "application-invalid" | "application-decision"
  | "profile-missing" | "review-empty" | "review-incomplete"
  | "auth-user" | "auth-refresh-rate-limit" | "access" | "access-denied"
  | "auth-password-sign-in" | "auth-password-update" | "profile-save" | "mfa-factor" | "mfa-verify"
  | "assessment-navigation" | "diagnostic-overview"
  | `${"review" | "profile" | "access" | "application"}-loading`;

export async function withProviderCondition(
  endpoint: Condition,
  check: (requestArrived: () => Promise<boolean>) => Promise<void>,
): Promise<void> {
  const directory = process.env.ECSKWELA_TEST_FAILURE_DIR;
  if (!directory) throw new Error("A private provider failure directory is required");
  const info = await stat(directory);
  if (!info.isDirectory() || info.mode & 0o077) throw new Error("Provider conditions require a private test directory");
  const marker = join(directory, endpoint);
  const arrival = join(directory, `${endpoint}-arrived`);
  await writeFile(marker, "", { flag: "wx", mode: 0o600 });
  try {
    await check(() => access(arrival).then(() => true, (error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") return false;
      throw error;
    }));
  } finally {
    for (const file of [marker, arrival]) {
      await unlink(file).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== "ENOENT") throw error;
      });
    }
  }
}
