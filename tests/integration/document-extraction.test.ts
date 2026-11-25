import { createConnection } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { describe, expect, test, vi } from "vitest";
import { AUTHORING_CPU_PORT, tryReserveAuthoringCpu } from "../../src/infrastructure/processing/authoring-cpu";
import { reserveAuthoringLane } from "../../worker/authoring-lane";
import { readDocumentBody } from "../../src/infrastructure/files/document-body";
import { documentFormat, DOCUMENT_MEDIA_TYPES, readDocumentFilename } from "../../src/infrastructure/files/document-format";
import type { DocumentFormat } from "../../src/infrastructure/files/document-format";
import { runDocumentSlot } from "../../worker/pdf-slot";
import { docxFixture, pdfFixture, pptxFixture } from "../fixtures/phase-03/documents/fixtures";

const timeout = 20_000;

function extract(bytes: Buffer, format: DocumentFormat) {
  return runDocumentSlot(Uint8Array.from(bytes).buffer, format, AbortSignal.timeout(timeout));
}

function receive(bytes: Buffer, format: DocumentFormat, signal?: AbortSignal) {
  return readDocumentBody(new Request("http://localhost", { method: "POST", body: Uint8Array.from(bytes), signal }), format);
}

function cpuIsReserved(): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = createConnection({ host: "127.0.0.1", port: AUTHORING_CPU_PORT });
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("error", () => resolve(false));
  });
}

describe("FR-COURSE-03 and FR-COURSE-04 local document upload and extraction", () => {
  test("retains native and English OCR text with each physical PDF page and warns for an empty page", async () => {
    const bytes = pdfFixture(["native", "scan", "mixed", "empty"]);
    expect(await receive(bytes, "pdf")).toMatchObject({ status: "valid" });
    const result = await extract(bytes, "pdf");
    expect(result).toEqual({
      failure: null,
      warnings: ["unreadable_page"],
      segments: [
        { position: 1, page_number: 1, method: "native", text: "Native queue lesson", warnings: [] },
        { position: 2, page_number: 2, method: "ocr", text: "FIFO", warnings: [] },
        { position: 3, page_number: 3, method: "native", text: "Native queue lesson", warnings: [] },
        { position: 4, page_number: 3, method: "ocr", text: "FIFO", warnings: [] },
        { position: 5, page_number: 4, method: "unreadable", text: "", warnings: ["unreadable_page"] },
      ],
    });
  }, timeout);

  test("uses DOCX structural order and keeps embedded instructional OCR distinct", async () => {
    const bytes = docxFixture(["First paragraph", "Second paragraph"], true);
    expect(await receive(bytes, "docx")).toMatchObject({ status: "valid" });
    expect(await extract(bytes, "docx")).toEqual({
      failure: null, warnings: [],
      segments: [
        { position: 1, method: "native", text: "First paragraph", warnings: [] },
        { position: 2, method: "native", text: "Second paragraph", warnings: [] },
        { position: 3, method: "ocr", text: "FIFO", warnings: [] },
      ],
    });
  }, timeout);

  test.each([false, true])("preserves reordered PPTX slides, including an empty slide, with alternate prefixes and an extra part %s", async (alias) => {
    const bytes = pptxFixture([2, 3, 1], 2, alias);
    expect(await receive(bytes, "pptx")).toMatchObject({ status: "valid" });
    expect(await extract(bytes, "pptx")).toEqual({
      failure: null, warnings: ["unreadable_slide"],
      segments: [
        { position: 1, slide_number: 1, method: "native", text: "Native slide part 2", warnings: [] },
        { position: 2, slide_number: 1, method: "ocr", text: "FIFO", warnings: [] },
        { position: 3, slide_number: 2, method: "unreadable", text: "", warnings: ["unreadable_slide"] },
        { position: 4, slide_number: 3, method: "native", text: "Native slide part 1", warnings: [] },
      ],
    });
  }, timeout);

  test("extracts DOCX body text with an alternate namespace prefix and ignores an archived main part", async () => {
    const bytes = docxFixture(["Canonical Word text"], false, undefined, true);
    expect(await receive(bytes, "docx")).toMatchObject({ status: "valid" });
    expect(await extract(bytes, "docx")).toEqual({
      failure: null, warnings: [],
      segments: [{ position: 1, method: "native", text: "Canonical Word text", warnings: [] }],
    });
  }, timeout);

  test("extracts PPTX slide text with alternate content prefixes under the standard manifest", async () => {
    const bytes = pptxFixture([2, 3, 1], undefined, false, true);
    expect(await receive(bytes, "pptx")).toMatchObject({ status: "valid" });
    expect(await extract(bytes, "pptx")).toMatchObject({
      failure: null, warnings: ["unreadable_slide"],
      segments: [
        { slide_number: 1, text: "Native slide part 2", method: "native" },
        { slide_number: 2, text: "", method: "unreadable" },
        { slide_number: 3, text: "Native slide part 1", method: "native" },
      ],
    });
  }, timeout);

  test("validates filename, MIME type, actual format and package integrity", async () => {
    expect(readDocumentFilename("Reference%20Deck.PPTX")).toBe("Reference Deck.PPTX");
    expect(documentFormat("Reference Deck.PPTX", DOCUMENT_MEDIA_TYPES.pptx)).toBe("pptx");
    expect(documentFormat("Reference Deck.PPTX", DOCUMENT_MEDIA_TYPES.docx)).toBeNull();
    expect(documentFormat("Reference Deck.pptm", DOCUMENT_MEDIA_TYPES.pptx)).toBeNull();
    expect(readDocumentFilename("%2Fdeck.pptx")).toBeNull();
    const word = docxFixture(["Fixture text"]);
    expect(await receive(word, "pptx")).toMatchObject({ status: "invalid" });
    expect(await receive(word.subarray(0, -10), "docx")).toMatchObject({ status: "invalid" });
    expect(await receive(pdfFixture(["native"]), "docx")).toMatchObject({ status: "invalid" });
    expect(await receive(Buffer.from("d0cf11e0a1b11ae1", "hex"), "docx")).toEqual({
      status: "invalid", reason: "Password-protected documents are unsupported.",
    });
  });

  test("accepts 10 MiB and refuses one extra byte during receipt and processing", async () => {
    const allowed = pdfFixture(["native"], 10_485_760);
    const excess = Buffer.concat([allowed, Buffer.from("\n")]);
    expect(allowed.length).toBe(10_485_760);
    expect(await receive(allowed, "pdf")).toMatchObject({ status: "valid" });
    expect(await receive(excess, "pdf")).toEqual({ status: "too-large" });
    expect(await extract(allowed, "pdf")).toMatchObject({ failure: null });
    expect(await extract(excess, "pdf")).toMatchObject({ failure: "invalid_input", warnings: ["document_byte_limit"] });
  }, timeout);

  test("includes empty PDF pages and PPTX slides in the exact page and slide limits", async () => {
    const pages = Array<"empty">(29).fill("empty");
    const pageBoundary = await extract(pdfFixture(["native", ...pages]), "pdf");
    expect(pageBoundary.failure).toBeNull();
    expect(pageBoundary.segments.at(-1)).toMatchObject({ page_number: 30, method: "unreadable" });
    expect(await extract(pdfFixture(["native", ...pages, "empty"]), "pdf"))
      .toMatchObject({ failure: "invalid_input", warnings: ["pdf_page_limit"], segments: [] });

    const understated = Buffer.from(pdfFixture(["native", ...pages, "empty"]).toString("latin1")
      .replace("/Count 31 /Kids", "/Count 01 /Kids"), "latin1");
    expect(await extract(understated, "pdf"))
      .toMatchObject({ failure: "invalid_input", warnings: ["pdf_page_limit"], segments: [] });

    const slides = Array.from({ length: 50 }, (_, i) => i + 1);
    const slideBoundary = await extract(pptxFixture(slides), "pptx");
    expect(slideBoundary.failure).toBeNull();
    expect(slideBoundary.segments.at(-1)).toMatchObject({ slide_number: 50, method: "unreadable" });
    expect(await extract(pptxFixture([...slides, 51]), "pptx"))
      .toMatchObject({ failure: "invalid_input", warnings: ["pptx_slide_limit"], segments: [] });
  }, timeout);

  test("counts inflated bytes in ignored OOXML entries at 100 MiB and one byte over", async () => {
    const allowed = docxFixture(["Expansion fixture"], false, 104_857_600);
    const excess = docxFixture(["Expansion fixture"], false, 104_857_601);
    expect(await receive(allowed, "docx")).toMatchObject({ status: "valid" });
    expect(await receive(excess, "docx")).toEqual({ status: "invalid", reason: "The expanded document exceeds 100 MiB." });
    expect(await extract(allowed, "docx")).toMatchObject({ failure: null });
    expect(await extract(excess, "docx"))
      .toMatchObject({ failure: "invalid_input", warnings: ["office_expansion_limit"], segments: [] });
  }, timeout);

  test("includes native and OCR Unicode characters in the exact 100,000-character budget", async () => {
    const native = "a".repeat(99_995) + "😀";
    const within = await extract(docxFixture([native], true), "docx");
    expect(within.failure).toBeNull();
    expect(within.segments.reduce((count, segment) => count + [...segment.text].length, 0)).toBe(100_000);
    expect(await extract(docxFixture([native + "a"], true), "docx"))
      .toMatchObject({ failure: "invalid_input", warnings: ["document_character_limit"], segments: [] });
  }, timeout);

  test("fails for no usable content", async () => {
    expect(await extract(pdfFixture(["empty"]), "pdf")).toMatchObject({
      failure: "unreadable", segments: [{ page_number: 1, method: "unreadable", text: "" }],
    });
  }, timeout);

  test("serializes receipt and extraction while the idle supervisor and web event loop stay available", async () => {
    const heavy = docxFixture(["Admission fixture"], false, 104_857_600);
    const small = docxFixture(["Next admission"]);
    const supervisor = await reserveAuthoringLane(0);
    const receiptAbort = new AbortController();
    try {
      const release = await tryReserveAuthoringCpu();
      if (!release) throw new Error("Expected the local authoring CPU reservation to be free.");
      try {
        expect(await receive(small, "docx")).toEqual({ status: "busy" });
        expect(await receive(pdfFixture(["native"]), "pdf")).toMatchObject({ status: "valid" });

        const scan = pdfFixture(["scan"]);
        const queuedBytes = Uint8Array.from(scan).buffer;
        const jobAbort = new AbortController();
        const queued = runDocumentSlot(queuedBytes, "pdf", jobAbort.signal);
        const stopped = expect(queued).rejects.toThrow();
        await delay(20);
        jobAbort.abort();
        await stopped;
        expect(queuedBytes.byteLength).toBe(scan.byteLength);
      } finally {
        await release();
      }

      let receiptFinished = false;
      const receipt = receive(heavy, "docx", receiptAbort.signal).finally(() => { receiptFinished = true; });
      await vi.waitFor(async () => expect(receiptFinished || await cpuIsReserved()).toBe(true), { interval: 5 });
      expect(await receive(pdfFixture(["native"]), "pdf")).toMatchObject({ status: "valid" });
      receiptAbort.abort();
      // The receipt can legitimately finish before cancellation reaches the thread.
      expect(["valid", "incomplete"]).toContain((await receipt).status);
      expect(await receive(small, "docx")).toMatchObject({ status: "valid" });
    } finally {
      receiptAbort.abort();
      await new Promise<void>((resolve) => supervisor.close(() => resolve()));
    }
  }, timeout);
});
