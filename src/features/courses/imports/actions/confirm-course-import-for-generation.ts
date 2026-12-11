"use server";

import { correctImportInput } from "@/src/infrastructure/processing/import-contract";
import { saveReviewedSource, type SavedImportReview } from "../mutations/course-import-mutations.server";
import { runImportOperation } from "../server/run-import-operation.server";

export async function confirmCourseImportForGeneration(input: unknown): Promise<SavedImportReview> {
  return runImportOperation(input, correctImportInput, (client, value) => saveReviewedSource(client, {
    p_run_id: value.runId,
    p_expected_draft_revision: value.draftRevision,
    p_expected_review_revision: value.reviewRevision,
    p_corrected_text: value.corrections,
    p_additions: value.additions,
  }, "generate"));
}
