import { z } from "zod";
import { DOCUMENT_MEDIA_TYPES, documentFilename } from "@/src/infrastructure/files/document-format";
import { DOCUMENT_MAX_BYTES } from "@/src/infrastructure/files/pdf";
import { ExtractionJobStatus, ExtractionReview } from "@/src/infrastructure/processing/import-contract";

export const importStatusResponseSchema = z.object({
  job: ExtractionJobStatus,
  review: ExtractionReview.nullable(),
}).nullable();

export const importUploadReceiptSchema = z.object({
  id: z.uuid(),
  kind: z.literal("document"),
  original_filename: documentFilename,
  media_type: z.enum(DOCUMENT_MEDIA_TYPES),
  byte_size: z.number().int().positive().max(DOCUMENT_MAX_BYTES),
});

export const importApiErrorSchema = z.object({
  message: z.string(),
  request_id: z.string(),
  field_errors: z.object({ file: z.string().optional() }).optional(),
});
