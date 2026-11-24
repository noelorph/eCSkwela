import { readFile } from "node:fs/promises";
import { expect, test } from "vitest";
import { runPdfSlot } from "../../../worker/pdf-slot";

test("the Node PDF slot extracts the labelled original with a physical page number", async () => {
  const file = await readFile(new URL("../../../tests/fixtures/phase-03/readable-import.pdf", import.meta.url));
  const bytes = Uint8Array.from(file).buffer;
  const result = await runPdfSlot(bytes, AbortSignal.timeout(15_000));
  expect(result).toEqual({
    failure: null,
    warnings: [],
    segments: [{
      position: 1, page_number: 1, method: "native", warnings: [],
      text: "eCSkwela Phase 3 test fixture\nA stack removes the most recently added item first.",
    }],
  });
}, 20_000);

test("the PDF slot terminates when the supervisor aborts before a result arrives", async () => {
  const shutdown = new AbortController();
  const pending = runPdfSlot(new ArrayBuffer(32), shutdown.signal);
  shutdown.abort();
  await expect(pending).rejects.toThrow();
});

function blankPdf(pages: number): ArrayBuffer {
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Count ${pages} /Kids [${Array.from(
      { length: pages }, (_, index) => `${index + 3} 0 R`,
    ).join(" ")}] >>`,
    ...Array<string>(pages).fill("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >>"),
  ];
  let pdf = "%PDF-1.4\n";
  const entries = ["0000000000 65535 f \n"];
  objects.forEach((body, index) => {
    entries.push(`${String(pdf.length).padStart(10, "0")} 00000 n \n`);
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  return new TextEncoder().encode(pdf + `xref\n0 ${entries.length}\n${entries.join("")}` +
    `trailer\n<< /Size ${entries.length} /Root 1 0 R >>\nstartxref\n${pdf.length}\n%%EOF\n`).buffer;
}

test("the physical page limit includes blank pages", async () => {
  const allowed = await runPdfSlot(blankPdf(30), AbortSignal.timeout(15_000));
  expect(allowed.failure).toBe("unreadable");
  expect(allowed.segments.map(({ page_number }) => page_number)).toEqual(
    Array.from({ length: 30 }, (_, index) => index + 1),
  );

  const overLimit = await runPdfSlot(blankPdf(31), AbortSignal.timeout(15_000));
  expect(overLimit).toEqual({ failure: "invalid_input", warnings: ["pdf_page_limit"], segments: [] });
}, 35_000);
