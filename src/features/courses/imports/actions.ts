"use server";

import { acceptImport, cancelImport, runImportOperation, saveImportReview } from "./course-import.server";
import {
  cancelImportInput, confirmImportInput, correctImportInput, retryImportInput, startImportInput,
} from "@/src/infrastructure/processing/import-contract";
import type { CourseImport, ExtractionReview, ImportError } from "@/src/infrastructure/processing/import-contract";

type AcceptedImport = { status: "accepted"; jobId: string } | ImportError;
type SavedReview = { status: "saved"; review: ExtractionReview } | ImportError;

export async function startCourseImport(input: unknown): Promise<AcceptedImport> {
  return runImportOperation(input, startImportInput, (client, value) => acceptImport(client, {
    p_version_id: value.draftId,
    p_expected_revision: value.draftRevision,
    p_source_file_id: value.fileId,
    p_request_key: value.requestKey,
  }));
}

export async function cancelCourseImport(input: unknown): Promise<{ status: "updated"; import: CourseImport } | ImportError> {
  return runImportOperation(input, cancelImportInput, (client, { jobId }) => cancelImport(client, jobId));
}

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

export async function saveCourseImportCorrections(input: unknown): Promise<SavedReview> {
  return runImportOperation(input, correctImportInput, (client, value) => saveImportReview(client, {
    p_run_id: value.runId,
    p_expected_draft_revision: value.draftRevision,
    p_expected_review_revision: value.reviewRevision,
    p_corrected_text: value.corrections,
  }));
}

export async function confirmCourseImport(input: unknown): Promise<SavedReview> {
  return runImportOperation(input, confirmImportInput, (client, value) => saveImportReview(client, {
    p_run_id: value.runId,
    p_expected_draft_revision: value.draftRevision,
    p_expected_review_revision: value.reviewRevision,
    p_confirm: true,
  }));
}
