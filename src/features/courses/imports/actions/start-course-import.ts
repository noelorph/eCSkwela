"use server";

import { startImportInput } from "@/src/infrastructure/processing/import-contract";
import { acceptImport } from "../mutations/course-import-mutations.server";
import type { AcceptedImport } from "../mutations/course-import-mutations.server";
import { runImportOperation } from "../server/run-import-operation.server";

export async function startCourseImport(input: unknown): Promise<AcceptedImport> {
  return runImportOperation(input, startImportInput, (client, value) => acceptImport(client, {
    p_version_id: value.draftId,
    p_expected_revision: value.draftRevision,
    p_source_file_id: value.fileId,
    p_request_key: value.requestKey,
  }));
}
