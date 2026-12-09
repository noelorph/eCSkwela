import "server-only";

import { confirmedSource, confirmImportInput } from "@/src/infrastructure/processing/import-contract";
import type { ConfirmedGenerationSource, ImportError } from "@/src/infrastructure/processing/import-contract";
import { importFailure, runImportOperation } from "./run-import-operation.server";

type ConfirmedSourceResult = { status: "confirmed"; source: ConfirmedGenerationSource } | ImportError;

export async function readConfirmedGenerationSource(input: unknown): Promise<ConfirmedSourceResult> {
  return runImportOperation(input, confirmImportInput, async (client, value): Promise<ConfirmedSourceResult> => {
    const result = await client.rpc("confirmed_generation_source", {
      p_run_id: value.runId,
      p_expected_draft_revision: value.draftRevision,
      p_expected_review_revision: value.reviewRevision,
    });
    if (result.error) return importFailure(result.error.code);
    return { status: "confirmed", source: confirmedSource(result.data) };
  });
}
