import { setTimeout as sleep } from "node:timers/promises";
import { tryReserveAuthoringCpu } from "../src/infrastructure/processing/authoring-cpu.ts";
import { runDocumentThread } from "../src/infrastructure/processing/document-thread.ts";
import { z } from "zod";
import { IMPORT_MAX_PAGES } from "../src/infrastructure/processing/import-contract.ts";

import type { DocumentFormat } from "../src/infrastructure/files/document-format.ts";
import { IMPORT_MAX_SLIDES } from "../src/infrastructure/files/office-container.ts";

const report = z.object({
  failure: z.enum(["invalid_input", "unreadable"]).nullable(),
  warnings: z.array(z.string()),
  segments: z.array(z.object({
    position: z.number().int().positive(),
    page_number: z.number().int().positive().max(IMPORT_MAX_PAGES).optional(),
    slide_number: z.number().int().positive().max(IMPORT_MAX_SLIDES).optional(),
    text: z.string(),
    method: z.enum(["native", "ocr", "unreadable"]),
    warnings: z.array(z.string()),
  })),
});
export type ExtractionResult = z.infer<typeof report>;

export function runPdfSlot(bytes: ArrayBuffer, signal: AbortSignal): Promise<ExtractionResult> {
  return runDocumentSlot(bytes, "pdf", signal);
}

export async function runDocumentSlot(
  bytes: ArrayBuffer, format: DocumentFormat, signal: AbortSignal,
): Promise<ExtractionResult> {
  let release = null;
  while (!release) {
    signal.throwIfAborted();
    release = await tryReserveAuthoringCpu();
    if (!release) await sleep(100, undefined, { signal });
  }
  try {
    const message = await runDocumentThread(
      new URL("./pdf-extraction.ts", import.meta.url), { bytes, format }, [bytes], signal,
    );
    const result = report.safeParse(message);
    if (!result.success) throw new Error("Invalid document extraction result.");
    return result.data;
  } finally {
    await release();
  }
}
