import "server-only";

import type { CurrentAccess } from "@/src/features/accounts/access/queries/read-current-access.server";
import { ExtractionJobStatus, ExtractionReview } from "@/src/infrastructure/processing/import-contract";
import type { CourseImport, ImportError } from "@/src/infrastructure/processing/import-contract";
import type { Database } from "@/src/infrastructure/supabase/database.types";
import { importFailure } from "./run-import-operation.server";

export async function loadExtractionStatus(
  client: CurrentAccess["client"],
  args: Database["public"]["Functions"]["extraction_job_status"]["Args"],
): Promise<CourseImport | ImportError | null> {
  // The database expires overdue work before projecting either read or cancel results.
  const result = await client.rpc("extraction_job_status", args);
  if (result.error) return importFailure(result.error.code);
  if (result.data === null) return null;
  const job = ExtractionJobStatus.parse(result.data);
  if (!job.extraction_run_id) return { job, review: null };

  const review = await client.rpc("review_extraction", { p_run_id: job.extraction_run_id });
  if (review.error) return importFailure(review.error.code);
  return { job, review: ExtractionReview.parse(review.data) };
}
