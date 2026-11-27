import "server-only";

import { z } from "zod";
import type { CourseImport, ImportError } from "@/src/infrastructure/processing/import-contract";
import { loadExtractionStatus } from "../server/load-extraction-status.server";
import { importFailure, runImportOperation, unavailableImport } from "../server/run-import-operation.server";

export async function readLatestCourseImport(draftId: string): Promise<CourseImport | null> {
  const result = await readLatestCourseImportStatus(draftId);
  if (result && "status" in result) {
    if (result.code === "UNAVAILABLE") throw new Error("The latest import could not be loaded.");
    return null;
  }
  return result;
}

export async function readLatestCourseImportStatus(draftId: string): Promise<CourseImport | ImportError | null> {
  return runImportOperation(draftId, z.uuid(), async (client, id, userId) => {
    const draft = await client.from("course_versions")
      .select("id, course:courses!course_versions_course_id_fkey!inner(id)")
      .eq("id", id)
      .eq("course.professor_id", userId)
      .in("course.availability", ["draft", "published"])
      .eq("format", "text")
      .is("published_at", null)
      .maybeSingle();
    if (draft.error) return importFailure(draft.error.code);
    if (!draft.data) return importFailure("42501");
    return loadExtractionStatus(client, { p_version_id: id });
  });
}

export async function readCourseImport(jobId: string): Promise<CourseImport | ImportError> {
  return runImportOperation(
    jobId, z.uuid(),
    async (client, id) => await loadExtractionStatus(client, { p_job_id: id }) ?? unavailableImport(),
  );
}
