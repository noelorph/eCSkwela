import { expect, test } from "vitest";
import { ExtractionReview, confirmedSource } from "./import-contract";

const runId = "61d7ffcc-52a0-47b5-9f48-81aac84a1eb0";
const segmentId = "00c7327d-d638-440f-9574-a319cc6a608e";
const additionId = "67e6b161-ee6a-48bb-a6fb-6daca91f1df7";
const time = "2026-12-08T00:00:00Z";
const explanation = "A partial or full scholarship satisfies the scholarship branch. The other two requirements still apply.";
const review = {
  id: runId, job_id: runId, source_file_id: runId, extractor_version: "fixture",
  outcome: "succeeded", warnings: ["partial_text"], started_at: time, finished_at: time,
  review_revision: 1, corrected_text: {}, confirmed_revision: null, confirmed_by: null, confirmed_at: null,
  original_filename: "Synthetic handout.pdf", media_type: "application/pdf",
  segments: [{
    id: segmentId, position: 1, text: "", page_number: 3, slide_number: null, method: "unreadable", warnings: [],
  }],
  additions: [{ id: additionId, segment_id: segmentId, figure_label: "Figure 3", text: explanation }],
};

test("FR-COURSE-04 preserves a professor's figure explanation at an unreadable location", () => {
  expect(ExtractionReview.parse(review)).toMatchObject({
    original_filename: "Synthetic handout.pdf", media_type: "application/pdf",
    additions: [{ id: additionId, segment_id: segmentId, figure_label: "Figure 3", text: explanation }],
    segments: [{ id: segmentId, page_number: 3, text: "", method: "unreadable" }],
  });
});

test("FR-COURSE-04 refuses an addition anchored outside the reviewed run", () => {
  expect(ExtractionReview.safeParse({
    ...review, additions: [{ ...review.additions[0], segment_id: runId }],
  }).success).toBe(false);
});

test("FR-COURSE-04 includes figure labels and additions in the effective text limit", () => {
  expect(ExtractionReview.safeParse({
    ...review, additions: [{ ...review.additions[0], text: "字".repeat(100_000) }],
  }).success).toBe(false);
});

test("FR-COURSE-05 confirmed source preserves a stable figure reference and omits unresolved gaps", () => {
  const committed = {
    ...review,
    confirmed_revision: 1, confirmed_by: runId, confirmed_at: time,
    segments: [
      { ...review.segments[0], id: runId, position: 1, page_number: 2 },
      { ...review.segments[0], position: 2 },
    ],
  };
  expect(confirmedSource({ draft_id: runId, draft_revision: 4, review: committed })).toEqual({
    draft_id: runId, draft_revision: 4, file_id: runId, run_id: runId, review_revision: 1,
    passages: [{
      reference: `${segmentId}/${additionId}`, segment_id: segmentId, addition_id: additionId,
      position: 2, page_number: 3, slide_number: null, text: explanation, figure_label: "Figure 3", method: "professor",
    }],
  });
});

test("FR-COURSE-05 refuses to project a review when later corrections invalidate its confirmation", () => {
  expect(() => confirmedSource({
    draft_id: runId, draft_revision: 4, review: {
      ...review, review_revision: 2, confirmed_revision: 1, confirmed_by: runId, confirmed_at: time,
    },
  })).toThrow();
});
