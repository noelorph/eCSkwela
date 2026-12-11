import { z } from "zod";
import { DOCUMENT_MEDIA_TYPES } from "../files/document-format.ts";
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

const sourceAddition = z.strictObject({
  id,
  segment_id: id,
  text: text.refine((value) => value.trim() !== ""),
  figure_label: text.refine((value) => value.trim() !== "").optional(),
});
const additions = z.array(sourceAddition).refine(
  (entries) => new Set(entries.map((entry) => entry.id)).size === entries.length,
);
export type SourceAddition = z.infer<typeof sourceAddition>;

export const ExtractionReview = z.object({
  id,
  job_id: id,
  source_file_id: id,
  original_filename: z.string().min(1),
  media_type: z.enum(DOCUMENT_MEDIA_TYPES),
  extractor_version: z.string(),
  outcome: z.enum(["succeeded", "failed"]),
  warnings,
  started_at: timestamp,
  finished_at: timestamp,
  review_revision: revision,
  corrected_text: z.record(id, text),
  additions,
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
}).refine((review) => {
  const readableIds = new Set(review.segments.filter((segment) => segment.method !== "unreadable")
    .map((segment) => segment.id));
  const segmentIds = new Set(review.segments.map((segment) => segment.id));
  const extractedLength = review.segments.reduce((count, segment) =>
    count + [...(review.corrected_text[segment.id] ?? segment.text)].length, 0);
  const addedLength = review.additions.reduce((count, addition) =>
    count + [...addition.text].length + [...(addition.figure_label ?? "")].length, 0);
  return Object.keys(review.corrected_text).every((key) => readableIds.has(key))
    && review.additions.every((addition) => segmentIds.has(addition.segment_id))
    && extractedLength + addedLength <= IMPORT_MAX_CHARACTERS;
}, "Invalid source references or review text limit exceeded");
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
  additions: additions.optional(),
});

type PassageLocation = {
  reference: string;
  segment_id: string;
  position: number;
  page_number: number | null;
  slide_number: number | null;
  text: string;
};
type ConfirmedPassage = PassageLocation & (
  | { method: "native" | "ocr" }
  | { method: "professor"; addition_id: string; figure_label?: string }
);

export type ConfirmedGenerationSource = {
  draft_id: string;
  draft_revision: number;
  file_id: string;
  run_id: string;
  review_revision: number;
  passages: ConfirmedPassage[];
};

const confirmedReview = z.object({
  draft_id: id,
  draft_revision: draftRevision,
  review: ExtractionReview.refine((review) =>
    review.outcome === "succeeded" && review.confirmed_revision === review.review_revision),
});

export function sourcePassages(review: Pick<ExtractionReview, "segments" | "corrected_text" | "additions">): ConfirmedPassage[] {
  return review.segments.flatMap<ConfirmedPassage>((segment) => {
    const location = {
      segment_id: segment.id, position: segment.position, page_number: segment.page_number, slide_number: segment.slide_number,
    };
    const additions = review.additions.filter((addition) => addition.segment_id === segment.id);
    const text = review.corrected_text[segment.id] ?? segment.text;
    const passages: ConfirmedPassage[] = [];
    if (segment.method !== "unreadable" && text.trim()) {
      passages.push({ ...location, reference: segment.id, method: segment.method, text });
    }
    for (const { id, text, figure_label } of additions) {
      passages.push({
        ...location, reference: `${segment.id}/${id}`, addition_id: id, method: "professor", text, figure_label,
      });
    }
    return passages;
  });
}

export function confirmedSource(input: unknown): ConfirmedGenerationSource {
  const { draft_id, draft_revision, review } = confirmedReview.parse(input);
  return {
    draft_id, draft_revision, file_id: review.source_file_id, run_id: review.id,
    review_revision: review.review_revision, passages: sourcePassages(review),
  };
}
