import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import { ExtractionReview } from "@/src/infrastructure/processing/import-contract";
import { ImportReview } from "./import-review";

vi.mock("../actions/confirm-course-import", () => ({ confirmCourseImport: vi.fn() }));
vi.mock("../actions/save-course-import-corrections", () => ({ saveCourseImportCorrections: vi.fn() }));

const id = "61d7ffcc-52a0-47b5-9f48-81aac84a1eb0";
const gap = "00c7327d-d638-440f-9574-a319cc6a608e";
const time = "2026-12-08T00:00:00Z";
const review = ExtractionReview.parse({
  id, job_id: id, source_file_id: id, extractor_version: "fixture", outcome: "succeeded",
  original_filename: "Synthetic handout.pdf", media_type: "application/pdf",
  warnings: ["partial_text"], started_at: time, finished_at: time,
  review_revision: 1, confirmed_revision: null, confirmed_by: null, confirmed_at: null,
  corrected_text: {}, additions: [],
  segments: [
    { id, position: 1, page_number: 2, slide_number: null, method: "ocr", text: "Handout text", warnings: ["low_confidence"] },
    { id: gap, position: 2, page_number: 3, slide_number: null, method: "unreadable", text: "", warnings: ["unreadable_page"] },
  ],
});

test("FR-COURSE-04 exposes page headings, page viewing and a way to supplement an unreadable location", () => {
  const html = renderToStaticMarkup(<ImportReview review={review} draftRevision={2}
    edits={{}} setEdits={vi.fn()} additions={null} setAdditions={vi.fn()}
    pending={null} setPending={vi.fn()} onStale={vi.fn()} onSaved={vi.fn()}
    canWrite isImporting={false} regionRef={null} />);
  expect(html).toMatch(/<h4[^>]*>Page 3<\/h4>/);
  expect(html).toContain("Open page 3");
  expect(html).toContain("Add professor-supplied text: Page 3");
});

test("FR-COURSE-05 identifies the selected formats and unresolved source in the confirmation dialog", () => {
  const html = renderToStaticMarkup(<ImportReview review={review} draftRevision={2}
    edits={{ [id]: "Pending correction" }} setEdits={vi.fn()} additions={null} setAdditions={vi.fn()}
    pending={null} setPending={vi.fn()} onStale={vi.fn()} onSaved={vi.fn()}
    generation={{ confirm: vi.fn(), types: ["multiple_choice", "true_false"] }}
    canWrite isImporting={false} regionRef={null} />);
  expect(html).toContain("Question types: Multiple choice, True/false");
  expect(html).toContain("Synthetic handout.pdf");
  expect(html).toContain("Locations without usable text will be omitted from generation.</p><ul class=\"list-disc ps-5\"><li>Page 3</li>");
  expect(html).toContain("extraction warnings.</p><ul class=\"list-disc ps-5\"><li>Page 2</li>");
  expect(html).toContain(">Cancel</button>");
  expect(html).toContain("Pending correction");
});
