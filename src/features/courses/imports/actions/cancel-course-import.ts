"use server";

import { cancelImportInput } from "@/src/infrastructure/processing/import-contract";
import { cancelImport } from "../mutations/course-import-mutations.server";
import type { UpdatedImport } from "../mutations/course-import-mutations.server";
import { runImportOperation } from "../server/run-import-operation.server";

export async function cancelCourseImport(input: unknown): Promise<UpdatedImport> {
  return runImportOperation(input, cancelImportInput, (client, { jobId }) => cancelImport(client, jobId));
}
