"use server";

import { confirmImportInput } from "@/src/infrastructure/processing/import-contract";
import { saveImportReview } from "../mutations/course-import-mutations.server";
import type { SavedImportReview } from "../mutations/course-import-mutations.server";
import { runImportOperation } from "../server/run-import-operation.server";

export async function confirmCourseImport(input: unknown): Promise<SavedImportReview> {
  return runImportOperation(input, confirmImportInput, (client, value) => saveImportReview(client, {
    p_run_id: value.runId,
    p_expected_draft_revision: value.draftRevision,
    p_expected_review_revision: value.reviewRevision,
    p_confirm: true,
  }));
}
