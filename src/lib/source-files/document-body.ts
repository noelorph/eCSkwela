import { readBoundedBody } from "./bounded-body.ts";
import type { DocumentFormat } from "./document-format.ts";
import { join } from "node:path";
import { tryReserveAuthoringCpu } from "../processing/authoring-cpu.ts";
import { runDocumentThread } from "../processing/document-thread.ts";
import { DOCUMENT_MAX_BYTES, hasPdfStructure } from "./pdf.ts";

const reasons = {
  invalid_office_document: "The file does not have a valid structure for its document format.",
  protected_document: "Password-protected documents are unsupported.",
  office_expansion_limit: "The expanded document exceeds 100 MiB.",
  pptx_slide_limit: "The presentation exceeds 50 slides.",
};

export async function readDocumentBody(request: Request, format: DocumentFormat): Promise<
  { status: "valid"; bytes: Buffer<ArrayBuffer> } |
  { status: "too-large" | "incomplete" | "busy" } |
  { status: "invalid"; reason: string }
> {
  const body = await readBoundedBody(request, DOCUMENT_MAX_BYTES);
  if (body.status !== "valid") return body;
  if (format === "pdf") {
    return hasPdfStructure(body.bytes)
      ? body
      : { status: "invalid", reason: "The file does not have a valid PDF structure." };
  }
  if (request.signal.aborted) return { status: "incomplete" };
  const release = await tryReserveAuthoringCpu();
  if (!release) return { status: "busy" };
  try {
    // The prototype runs Next and its Node worker from the same checkout.
    const entry = join(process.cwd(), "worker", "office-receipt.ts");
    const bytes = Uint8Array.from(body.bytes).buffer;
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(30_000)]);
    const warning = await runDocumentThread(entry, { bytes, format }, [bytes], signal);
    if (warning === null) return body;
    if (typeof warning !== "string" || !Object.hasOwn(reasons, warning)) {
      throw new Error("Invalid office receipt result.");
    }
    return { status: "invalid", reason: reasons[warning as keyof typeof reasons] };
  } catch (error) {
    if (request.signal.aborted) return { status: "incomplete" };
    throw error;
  } finally {
    await release();
  }
}
