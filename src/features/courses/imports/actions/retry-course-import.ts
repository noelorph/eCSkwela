"use server";

import { retryImportInput } from "@/src/infrastructure/processing/import-contract";
import { acceptImport } from "../mutations/course-import-mutations.server";
import type { AcceptedImport } from "../mutations/course-import-mutations.server";
import { runImportOperation } from "../server/run-import-operation.server";

export async function retryCourseImport(input: unknown): Promise<AcceptedImport> {
  // start_extraction validates the prior job and returns an existing receipt for an exact repeat.
  return runImportOperation(input, retryImportInput, (client, value) => acceptImport(client, {
    p_version_id: value.draftId,
    p_expected_revision: value.draftRevision,
    p_source_file_id: value.fileId,
    p_request_key: value.requestKey,
    p_retry_of_job_id: value.jobId,
  }));
}
