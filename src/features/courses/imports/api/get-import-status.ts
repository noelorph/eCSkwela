import { API_PATHS } from "@/src/config/api-paths";
import type { CourseImport } from "@/src/infrastructure/processing/import-contract";
import { importStatusResponseSchema } from "../schemas/import-api-response.schema";
import { readImportRequestError, type ImportRequestError } from "./read-import-request-error";

export type ImportStatusError = { trouble: ImportRequestError; requiresRecheck: boolean };

type ImportStatusResult =
  | { status: "received"; latest: CourseImport | null }
  | ({ status: "unavailable" } & ImportStatusError);

export async function getImportStatus(
  draftId: string, jobId: string | undefined, signal: AbortSignal,
): Promise<ImportStatusResult> {
  const fallback = { message: "Import status is temporarily unavailable." };
  try {
    const path = jobId ? API_PATHS.AUTHORING.JOB(jobId) : API_PATHS.AUTHORING.LATEST_JOB(draftId);
    const response = await fetch(path, { cache: "no-store", signal });
    if (!response.ok) {
      const trouble = readImportRequestError(await response.json().catch(() => null), fallback);
      const requiresRecheck = [401, 403, 404].includes(response.status);
      return {
        status: "unavailable", requiresRecheck,
        trouble: requiresRecheck
          ? { ...trouble, message: "Sign in again with the professor account that started this import, then recheck its status." }
          : response.status === 503 ? { ...trouble, message: fallback.message } : trouble,
      };
    }
    const latest = importStatusResponseSchema.parse(await response.json());
    if ((jobId && latest?.job.id !== jobId) || (latest && latest.job.target_version_id !== draftId)) {
      throw new Error("Unexpected import response.");
    }
    return { status: "received", latest };
  } catch {
    return { status: "unavailable", requiresRecheck: false, trouble: fallback };
  }
}
