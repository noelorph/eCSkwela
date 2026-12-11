import "server-only";

import { z } from "zod";
import type { CurrentAccess } from "@/src/features/accounts/access/queries/read-current-access.server";
import { ExtractionReview } from "@/src/infrastructure/processing/import-contract";
import type { CourseImport, ImportError } from "@/src/infrastructure/processing/import-contract";
import type { Database } from "@/src/infrastructure/supabase/database.types";
import { loadExtractionStatus } from "../server/load-extraction-status.server";
import { importFailure, unavailableImport } from "../server/run-import-operation.server";

type Client = CurrentAccess["client"];
type Functions = Database["public"]["Functions"];

export type AcceptedImport = { status: "accepted"; jobId: string } | ImportError;
export type UpdatedImport = { status: "updated"; import: CourseImport } | ImportError;
export type SavedImportReview = { status: "saved"; review: ExtractionReview } | ImportError;

export async function acceptImport(client: Client, args: Functions["start_extraction"]["Args"]): Promise<AcceptedImport> {
  const result = await client.rpc("start_extraction", args);
  if (result.error) return importFailure(result.error.code);
  return { status: "accepted", jobId: z.uuid().parse(result.data) };
}

export async function cancelImport(client: Client, jobId: string): Promise<UpdatedImport> {
  const result = await loadExtractionStatus(client, { p_job_id: jobId, p_cancel: true });
  if (result === null) return unavailableImport();
  if ("status" in result) return result;
  return { status: "updated", import: result };
}

export async function saveImportReview(
  client: Client, args: Functions["review_extraction"]["Args"],
): Promise<SavedImportReview> {
  const result = await client.rpc("review_extraction", args);
  if (result.error) return importFailure(result.error.code);
  return { status: "saved", review: ExtractionReview.parse(result.data) };
}

type ReviewEdits = Functions["confirm_extraction_for_generation"]["Args"];

export async function saveReviewedSource(
  client: Client, args: ReviewEdits, operation: "save" | "generate",
): Promise<SavedImportReview> {
  const saved = await client.rpc("review_extraction", { p_run_id: args.p_run_id });
  if (saved.error) return importFailure(saved.error.code);
  const review = ExtractionReview.parse(saved.data);
  if (review.review_revision !== args.p_expected_review_revision) return importFailure("PT409");
  if (!ExtractionReview.safeParse({
    ...review,
    corrected_text: args.p_corrected_text ?? review.corrected_text,
    additions: args.p_additions ?? review.additions,
  }).success) return importFailure("22023");

  const result = operation === "generate"
    ? await client.rpc("confirm_extraction_for_generation", args)
    : await client.rpc("save_extraction_review", {
      ...args,
      p_corrected_text: args.p_corrected_text ?? review.corrected_text,
      p_additions: args.p_additions ?? review.additions,
    });
  if (result.error) return importFailure(result.error.code);
  return { status: "saved", review: ExtractionReview.parse(result.data) };
}
