import { z } from "zod";
import type { CourseActionState } from "../../features/courses/shared/types/action-state.ts";

export const IMPORT_MAX_PAGES = 30;
export const IMPORT_MAX_CHARACTERS = 100_000;

const id = z.uuid();
const timestamp = z.iso.datetime({ offset: true });
const position = z.number().int().positive();
const revision = z.number().int().min(0).max(2_147_483_647);
const warnings = z.array(z.string());
const text = z.string().refine(
  (value) => !value.includes("\0") && [...value].length <= IMPORT_MAX_CHARACTERS,
);

export const ExtractionJobStatus = z.object({
  id,
  state: z.enum(["queued", "running", "succeeded", "failed"]),
  failure_code: z.enum([
    "invalid_input", "unreadable", "temporary_failure", "cancelled", "stale_draft", "access_lost", "timed_out",
  ]).nullable(),
  source_file_id: id,
  target_version_id: id,
  input_draft_revision: position,
  retry_of_job_id: id.nullable(),
  accepted_at: timestamp,
  finished_at: timestamp.nullable(),
  extraction_run_id: id.nullable(),
});
export type ExtractionJobStatus = z.infer<typeof ExtractionJobStatus>;

export const ExtractionReview = z.object({
  id,
  job_id: id,
  source_file_id: id,
  extractor_version: z.string(),
  outcome: z.enum(["succeeded", "failed"]),
  warnings,
  started_at: timestamp,
  finished_at: timestamp,
  review_revision: revision,
  corrected_text: z.record(id, text),
  confirmed_revision: revision.nullable(),
  confirmed_by: id.nullable(),
  confirmed_at: timestamp.nullable(),
  segments: z.array(z.object({
    id,
    position,
    text,
    page_number: position.max(IMPORT_MAX_PAGES).nullable(),
    slide_number: position.max(50).nullable(),
    method: z.enum(["native", "ocr", "unreadable"]),
    warnings,
  })),
});
export type ExtractionReview = z.infer<typeof ExtractionReview>;

export type CourseImport = { job: ExtractionJobStatus; review: ExtractionReview | null };
export type ImportError = Extract<CourseActionState, { status: "error" }>;

const draftRevision = revision.min(1);
export const startImportInput = z.object({ draftId: id, draftRevision, fileId: id, requestKey: id });
export const cancelImportInput = z.object({ jobId: id });
export const retryImportInput = startImportInput.extend({ jobId: id });
export const confirmImportInput = z.object({ runId: id, draftRevision, reviewRevision: revision });
export const correctImportInput = confirmImportInput.extend({
  corrections: z.record(id, text).refine(
    (entries) => Object.values(entries).reduce((count, value) => count + [...value].length, 0)
      <= IMPORT_MAX_CHARACTERS,
  ),
});
