import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { GenerationSourcePassages } from "./source-panel";

test("FR-COURSE-05 shows every citation in order and preserves correction and addition text", () => {
  const originalText = "Either scholarship satisfies the branch.\nBoth other requirements still apply.";
  const html = renderToStaticMarkup(<GenerationSourcePassages passages={[
    { reference: "corrected", position: 1, page_number: null, slide_number: 2, method: "ocr",
      corrected: true, text: "The original OCR line was corrected." },
    { reference: "added", position: 2, page_number: 3, slide_number: null, figure_label: "Figure 3",
      method: "professor", corrected: false, text: originalText },
    { reference: "missing", position: null, page_number: null, slide_number: null, method: "unavailable",
      corrected: false, text: null },
  ]} />);
  expect(html).toContain("Slide 2 · Professor correction");
  expect(html).toContain("The original OCR line was corrected.");
  expect(html).toContain("Page 3, Figure 3 · Professor addition");
  expect(html).toContain(originalText);
  expect(html).toContain("Location unavailable · Passage unavailable");
  expect(html).toContain("This passage is unavailable.");
  expect(html.indexOf("Slide 2")).toBeLessThan(html.indexOf("Figure 3"));
});

test("FR-COURSE-05 identifies missing citations", () => {
  expect(renderToStaticMarkup(<GenerationSourcePassages passages={[]} />))
    .toContain("No confirmed passages are available.");
});
