import { access } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { parentPort, workerData } from "node:worker_threads";
import { OfficeErrorType, OfficeParser, OfficeWarningType, terminateOcr } from "officeparser";
import type { OfficeContentNode, OfficeParserConfig } from "officeparser";
import { IMPORT_MAX_CHARACTERS, IMPORT_MAX_PAGES } from "../src/infrastructure/processing/import-contract.ts";
import { InvalidOfficeDocument, inspectOfficeContainer, OFFICE_MAX_EXPANDED_BYTES } from "../src/infrastructure/files/office-container.ts";
import { DOCUMENT_MAX_BYTES, hasPdfStructure } from "../src/infrastructure/files/pdf.ts";
import type { DocumentFormat } from "../src/infrastructure/files/document-format.ts";
import type { ExtractionResult } from "./pdf-slot.ts";
import { isBoundedOcrRaster, MAX_OCR_RASTER_PIXELS } from "./ocr-raster.ts";

const require = createRequire(import.meta.url);
const parserEntry = require.resolve("officeparser");
const parserRequire = createRequire(parserEntry);
const tesseractRequire = createRequire(parserRequire.resolve("tesseract.js"));
const pdfRoot = dirname(parserRequire.resolve("pdfjs-dist/package.json"));
const langPath = join(dirname(require.resolve("@tesseract.js-data/eng")), "4.0.0_best_int");
const workerPath = parserRequire.resolve("tesseract.js/src/worker-script/node/index.js");
const corePath = dirname(tesseractRequire.resolve("tesseract.js-core"));
const pdfCMapUrl = join(pdfRoot, "cmaps");
const pdfDecoderUrl = join(pdfRoot, "wasm");

// PDF.js can trust an understated /Count. The pinned package also ships a bounded
// cross-reference reader that walks /Kids without using /Count or loading page contents.
const { PdfReader }: {
  PdfReader: new (bytes: Uint8Array) => {
    open(): boolean;
    pages(limit: number): unknown[];
    trailer: Map<string, unknown>;
  };
} = parserRequire(join(dirname(parserEntry), "parsers/pdf/pdfFile.js"));

// The pinned parser exposes this helper internally and uses the same serial OCR pool.
const { ocrDuringParse }: {
  ocrDuringParse(
    image: Buffer, config: OfficeParserConfig, name: string, mimeType: string,
  ): Promise<string | undefined>;
} = parserRequire(join(dirname(parserEntry), "utils/ocrUtils.js"));
const ocrConfig = { language: "eng", langPath, workerPath, corePath, cacheMethod: "none" } as const;

function invalid(warning: string): ExtractionResult {
  return { failure: "invalid_input", warnings: [warning], segments: [] };
}

function isProtected(error: unknown): boolean {
  if (!(error instanceof Error) || !("officeIssue" in error)) return false;
  const issue = error.officeIssue;
  return typeof issue === "object" && issue !== null && "code" in issue &&
    (issue.code === OfficeErrorType.PASSWORD_REQUIRED || issue.code === OfficeErrorType.PASSWORD_INCORRECT);
}

function containsImage(node: OfficeContentNode): boolean {
  return node.type === "image" || Boolean(node.children?.some(containsImage));
}

async function extract(bytes: Buffer<ArrayBuffer>, format: DocumentFormat): Promise<ExtractionResult> {
  if (bytes.byteLength > DOCUMENT_MAX_BYTES) return invalid("document_byte_limit");
  let pages = 0;
  let slides = 0;
  let parserBytes = bytes;
  try {
    if (format === "pdf") {
      if (!hasPdfStructure(bytes)) return invalid("invalid_pdf");
      const reader = new PdfReader(bytes);
      if (!reader.open()) return invalid(reader.trailer.has("Encrypt") ? "protected_document" : "invalid_pdf");
      pages = reader.pages(IMPORT_MAX_PAGES + 1).length;
      if (pages > IMPORT_MAX_PAGES) return invalid("pdf_page_limit");
      if (pages < 1) return invalid("invalid_pdf");
    } else {
      ({ slides, parserBytes } = await inspectOfficeContainer(bytes, format, true));
    }
  } catch (error) {
    return invalid(error instanceof InvalidOfficeDocument ? error.warning : format === "pdf" ? "invalid_pdf" : "invalid_office_document");
  }

  // Deployment problems should trigger the worker's temporary failure path.
  await Promise.all([
    access(join(langPath, "eng.traineddata.gz")),
    access(join(pdfCMapUrl, "Adobe-Japan1-UCS2.bcmap")),
    access(join(pdfDecoderUrl, "jbig2.wasm")),
    access(join(pdfDecoderUrl, "openjpeg.wasm")),
  ]);

  const ast = await OfficeParser.parseOffice(parserBytes, {
    fileType: format,
    allowRemoteAssets: false,
    extractAttachments: true,
    ocr: format === "pdf",
    ocrConfig,
    pdfCMapUrl,
    pdfDecoderUrl,
    ignoreSlideMasters: true,
    onWarning: () => {},
    decompressionLimits: { maxUncompressedBytes: OFFICE_MAX_EXPANDED_BYTES },
    pdfParserConfig: {
      // The supervisor terminates this thread and its Tesseract worker on cancellation.
      separateProcess: false,
      pageRange: `1-${IMPORT_MAX_PAGES}`,
      extractTextColor: false,
      maxImagePixels: MAX_OCR_RASTER_PIXELS,
      keepHeadersAndFootersInPages: true,
    },
  }).catch((error: unknown) => isProtected(error) ? "protected" as const : null);
  if (ast === "protected") return invalid("protected_document");
  if (!ast) return invalid(format === "pdf" ? "invalid_pdf" : "invalid_office_document");

  if (format === "pdf") {
    if (ast.metadata.pages !== pages) return invalid("invalid_pdf");
    if (ast.warnings.some(({ code }) => code === OfficeWarningType.PDF_CONTENT_LIMIT_EXCEEDED)) {
      return invalid("pdf_parser_limit");
    }
  }

  const segments: ExtractionResult["segments"] = [];
  const warnings = new Set<string>();
  let characters = 0;
  let structuralPosition = 0;
  const unreadable = format === "pdf" ? "unreadable_page" : format === "pptx" ? "unreadable_slide" : "unreadable_section";
  const parserWarning = format === "pdf" ? "pdf_parser_warning" : "office_parser_warning";
  if (ast.warnings.length) warnings.add(parserWarning);
  const attachments = new Map<string, (typeof ast.attachments)[number] | null>();
  for (const attachment of ast.attachments) {
    // The parser exposes basenames. An ambiguous name cannot establish image provenance.
    attachments.set(attachment.name, attachments.has(attachment.name) ? null : attachment);
  }
  const ocrText = new Map<string, string | undefined>();
  const sectionByNumber = new Map<number, OfficeContentNode>();
  for (const node of ast.content) {
    if (node.type === "page" && node.metadata) sectionByNumber.set(node.metadata.pageNumber, node);
    if (node.type === "slide" && node.metadata) sectionByNumber.set(node.metadata.slideNumber, node);
  }

  function append(value: string, method: "native" | "ocr" | "unreadable", warning?: string): void {
    const text = value.replaceAll("\0", "").trim();
    if (!text && method !== "unreadable") return;
    // PostgreSQL length() counts Unicode code points.
    for (let offset = 0; offset < text.length;) {
      offset += (text.codePointAt(offset) ?? 0) > 0xffff ? 2 : 1;
      if (++characters > IMPORT_MAX_CHARACTERS) throw new RangeError("character_limit");
    }
    if (warning) warnings.add(warning);
    segments.push({
      position: segments.length + 1,
      ...(format === "pdf" ? { page_number: structuralPosition } : {}),
      ...(format === "pptx" ? { slide_number: structuralPosition } : {}),
      text, method, warnings: warning ? [warning] : [],
    });
  }

  async function collect(node: OfficeContentNode): Promise<void> {
    if (node.type === "image") {
      const name = node.metadata?.attachmentName;
      const image = name ? attachments.get(name) : undefined;
      if (name && image?.type === "image" && !ocrText.has(name)) {
        let recognized = image.ocrText;
        if (format !== "pdf") {
          const raster = Buffer.from(image.data, "base64");
          if (isBoundedOcrRaster(raster)) {
            recognized = await ocrDuringParse(raster, { ocrConfig, allowRemoteAssets: false, onWarning: () => {} },
              name, image.mimeType);
          }
        }
        ocrText.set(name, recognized);
      }
      const text = name ? ocrText.get(name) : undefined;
      if (text?.trim()) append(text, "ocr");
      else append("", "unreadable", "unreadable_image");
    } else if (!node.text || containsImage(node)) {
      for (const child of node.children ?? []) await collect(child);
    } else {
      append(node.text ?? "", "native");
    }
  }

  const sections = format === "docx" ? ast.content : Array.from(
    { length: format === "pdf" ? pages : slides }, (_, index) => sectionByNumber.get(index + 1),
  );
  try {
    for (const section of sections) {
      structuralPosition++;
      const before = segments.length;
      if (section) await collect(section);
      if (segments.length === before && format !== "docx") append("", "unreadable", unreadable);
      if (format === "pdf" && ast.warnings.some(({ page }) => page === structuralPosition)) {
        if (segments.length > before) segments[before].warnings.push(parserWarning);
      }
    }
  } catch (error) {
    if (!(error instanceof RangeError) || error.message !== "character_limit") throw error;
    return invalid(format === "pdf" ? "pdf_character_limit" : "document_character_limit");
  }
  if (segments.length === 0) warnings.add(unreadable);
  return { failure: segments.some(({ text }) => text) ? null : "unreadable", warnings: [...warnings], segments };
}

if (!parentPort || !workerData || !(workerData.bytes instanceof ArrayBuffer)) {
  throw new Error("Invalid document slot invocation.");
}
try {
  const result = await extract(Buffer.from(workerData.bytes), workerData.format);
  await terminateOcr();
  parentPort.postMessage(result);
} catch (error) {
  await terminateOcr();
  throw error;
}
