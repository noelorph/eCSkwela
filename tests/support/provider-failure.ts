import { stat, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";

type Condition =
  | "sign-out" | "sign-out-verification" | "resend" | "recovery-read"
  | "review-queue" | "review-reason" | "review-decision" | "profile-read"
  | "application-read" | "application-missing" | "profile-missing" | "review-empty" | "review-incomplete"
  | "assessment-navigation"
  | `${"review" | "profile" | "access" | "application"}-loading`;

export async function withProviderCondition(endpoint: Condition, check: () => Promise<void>): Promise<void> {
  const directory = process.env.ECSKWELA_TEST_FAILURE_DIR;
  if (!directory) throw new Error("A private provider failure directory is required");
  const info = await stat(directory);
  if (!info.isDirectory() || info.mode & 0o077) throw new Error("Provider conditions require a private test directory");
  const marker = join(directory, endpoint);
  await writeFile(marker, "", { flag: "wx", mode: 0o600 });
  try {
    await check();
  } finally {
    await unlink(marker).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") throw error;
    });
  }
}
