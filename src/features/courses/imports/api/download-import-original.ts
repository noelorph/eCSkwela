import { API_PATHS } from "@/src/config/api-paths";
import { DOCUMENT_MEDIA_TYPES, documentFormat, readDocumentFilename } from "@/src/infrastructure/files/document-format";
import { DOCUMENT_MAX_BYTES } from "@/src/infrastructure/files/pdf";
import { readImportRequestError, type ImportRequestError } from "./read-import-request-error";

export const IMPORT_DOWNLOAD_ERROR = "The original document could not be downloaded. Try again.";

type ImportDownloadResult =
  | { status: "downloaded"; filename: string; blob: Blob }
  | { status: "unavailable"; trouble: ImportRequestError };

async function readOriginalDocument(response: Response): Promise<{ filename: string; blob: Blob }> {
  const disposition = response.headers.get("content-disposition") ?? "";
  const attachment = /^attachment; filename="original\.(pdf|docx|pptx)"; filename\*=UTF-8''([^;]+)$/.exec(disposition);
  const filename = readDocumentFilename(attachment?.[2] ?? null);
  const format = filename && documentFormat(filename, response.headers.get("content-type"));
  const length = response.headers.get("x-original-byte-size") ?? "";
  const expectedBytes = Number(length);
  if (!filename || !format || format !== attachment?.[1] || !response.body ||
      !/^[1-9]\d*$/.test(length) || expectedBytes > DOCUMENT_MAX_BYTES) {
    throw new Error("Unexpected original document response.");
  }

  const reader = response.body.getReader();
  const chunks: BlobPart[] = [];
  let size = 0;
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > expectedBytes) throw new Error("Original document is larger than expected.");
      chunks.push(chunk.value);
    }
  } finally {
    reader.releaseLock();
  }
  if (size !== expectedBytes) throw new Error("Original document is incomplete.");
  const blob = new Blob(chunks, { type: DOCUMENT_MEDIA_TYPES[format] });
  const signature = format === "pdf" ? "%PDF-" : "PK\x03\x04";
  if (await blob.slice(0, signature.length).text() !== signature) throw new Error("Unexpected original document header.");
  return { filename, blob };
}

export async function downloadImportOriginal(fileId: string, signal?: AbortSignal): Promise<ImportDownloadResult> {
  const request = new AbortController();
  const fallback = { message: IMPORT_DOWNLOAD_ERROR };
  try {
    const response = await fetch(API_PATHS.FILES.DOWNLOAD(fileId), {
      cache: "no-store",
      credentials: "same-origin",
      redirect: "error",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(60_000), ...(signal ? [signal] : [])]),
    });
    if (response.status !== 200) {
      return { status: "unavailable", trouble: readImportRequestError(await response.json().catch(() => null), fallback) };
    }
    const original = await readOriginalDocument(response);
    return { status: "downloaded", ...original };
  } catch {
    return { status: "unavailable", trouble: fallback };
  } finally {
    request.abort();
  }
}
