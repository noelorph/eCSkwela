import { parentPort, workerData } from "node:worker_threads";
import { inspectOfficeContainer, InvalidOfficeDocument } from "../src/infrastructure/files/office-container.ts";
import { DOCUMENT_MAX_BYTES } from "../src/infrastructure/files/pdf.ts";

const input: unknown = workerData;
if (!parentPort || typeof input !== "object" || input === null ||
    !("bytes" in input) || !(input.bytes instanceof ArrayBuffer) ||
    input.bytes.byteLength > DOCUMENT_MAX_BYTES || !("format" in input) ||
    (input.format !== "docx" && input.format !== "pptx")) {
  throw new Error("Invalid office receipt invocation.");
}
try {
  await inspectOfficeContainer(Buffer.from(input.bytes), input.format);
  parentPort.postMessage(null);
} catch (error) {
  parentPort.postMessage(error instanceof InvalidOfficeDocument ? error.warning : "invalid_office_document");
}
