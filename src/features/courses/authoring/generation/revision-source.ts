import { z } from "zod";
import { ExtractionReview, sourcePassages } from "../../../../infrastructure/processing/import-contract";
import type { RevisionSource, RevisionSourcePassage } from "./revision-contract";

export const revisionCitations = z.object({
  runId: z.uuid(),
  reviewRevision: z.int().nonnegative(),
  originalFileId: z.uuid().nullable(),
  references: z.array(z.string()),
  review: z.unknown(),
});

export function projectRevisionSource(citations: z.infer<typeof revisionCitations> | null): RevisionSource {
  if (!citations) return { filename: null, originalFileId: null, reviewRevision: null, passages: [] };
  const { reviewRevision, runId, originalFileId, references, review: rawReview } = citations;
  const result = ExtractionReview.safeParse(rawReview);
  const review = result.success && result.data.id === runId && result.data.outcome === "succeeded" &&
    result.data.review_revision === reviewRevision && result.data.confirmed_revision === reviewRevision
    ? result.data
    : null;
  const remaining = new Set(references);
  const passages: RevisionSourcePassage[] = [];
  if (review) {
    for (const passage of sourcePassages(review)) {
      const { reference, position, page_number, slide_number, method, text, segment_id } = passage;
      if (!remaining.delete(reference)) continue;
      passages.push({
        reference, position, page_number, slide_number, text, method,
        corrected: method !== "professor" && Object.hasOwn(review.corrected_text, segment_id),
        ...(method === "professor" && passage.figure_label ? { figure_label: passage.figure_label } : {}),
      });
    }
  }
  for (const reference of remaining) {
    const segment = review?.segments.find(({ id }) => id === reference.split("/")[0]);
    passages.push({
      reference, position: segment?.position ?? null, page_number: segment?.page_number ?? null,
      slide_number: segment?.slide_number ?? null, text: null, method: "unavailable", corrected: false,
    });
  }
  passages.sort((a, b) => (a.position ?? Infinity) - (b.position ?? Infinity));
  return { filename: review?.original_filename ?? null, originalFileId, reviewRevision, passages };
}
