import "server-only";

import { z } from "zod";
import { readCurrentAccess } from "@/src/features/accounts/access/require-current-access";
import type { CurrentAccess } from "@/src/features/accounts/access/require-current-access";
import { actionFailure } from "@/src/features/courses/course-mutation";
import type { Database } from "@/src/infrastructure/supabase/database.types";
import { ExtractionJobStatus, ExtractionReview } from "@/src/infrastructure/processing/import-contract";
import type { CourseImport, ImportError } from "@/src/infrastructure/processing/import-contract";

type Client = CurrentAccess["client"];
type Functions = Database["public"]["Functions"];
type StatusArgs = Functions["extraction_job_status"]["Args"];

function unavailable(): ImportError {
  return actionFailure("UNAVAILABLE", "The import operation could not be confirmed. Reload to check your saved work.");
}

function importFailure(code: string | undefined): ImportError {
  switch (code) {
    case "42501":
      return actionFailure("PERMISSION_DENIED", "This import is unavailable to this account.");
    case "PT409":
    case "55000":
      return actionFailure("STALE_REVISION", "Reload the draft and import review before trying again.");
    case "22023":
    case "23514":
      return actionFailure("INVALID_INPUT", "Check the import fields and keep the reviewed text within 100,000 characters.");
    default:
      return unavailable();
  }
}

export async function runImportOperation<Input, Output>(
  input: unknown,
  schema: z.ZodType<Input>,
  operation: (client: Client, input: Input, userId: string) => Promise<Output | ImportError>,
): Promise<Output | ImportError> {
  try {
    const current = await readCurrentAccess();
    if (current.status === "denied" && current.reason === "provider-unavailable") return unavailable();
    if (current.status !== "granted") {
      return actionFailure("AUTHENTICATION_REQUIRED", "Sign in with an approved professor account.");
    }
    const { client, userId, role } = current.access;
    if (role !== "professor") {
      return actionFailure("PERMISSION_DENIED", "This import is unavailable to this account.");
    }
    const value = schema.safeParse(input);
    if (!value.success) return importFailure("22023");
    return await operation(client, value.data, userId);
  } catch {
    return unavailable();
  }
}

export async function acceptImport(
  client: Client, args: Functions["start_extraction"]["Args"],
): Promise<{ status: "accepted"; jobId: string } | ImportError> {
  const result = await client.rpc("start_extraction", args);
  if (result.error) return importFailure(result.error.code);
  return { status: "accepted", jobId: z.uuid().parse(result.data) };
}

export async function saveImportReview(
  client: Client, args: Functions["review_extraction"]["Args"],
): Promise<{ status: "saved"; review: ExtractionReview } | ImportError> {
  const result = await client.rpc("review_extraction", args);
  if (result.error) return importFailure(result.error.code);
  return { status: "saved", review: ExtractionReview.parse(result.data) };
}

async function readImport(client: Client, args: StatusArgs): Promise<CourseImport | ImportError | null> {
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

export async function cancelImport(
  client: Client, jobId: string,
): Promise<{ status: "updated"; import: CourseImport } | ImportError> {
  const result = await readImport(client, { p_job_id: jobId, p_cancel: true });
  if (result === null) return unavailable();
  if ("status" in result) return result;
  return { status: "updated", import: result };
}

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
    return readImport(client, { p_version_id: id });
  });
}

export async function readCourseImport(jobId: string): Promise<CourseImport | ImportError> {
  return runImportOperation(
    jobId, z.uuid(),
    async (client, id) => await readImport(client, { p_job_id: id }) ?? unavailable(),
  );
}
