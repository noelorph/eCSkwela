import { API_PATHS } from "@/src/config/api-paths";
import { DOCUMENT_MEDIA_TYPES, documentFormat, type DocumentFormat } from "@/src/infrastructure/files/document-format";
import { DOCUMENT_MAX_BYTES } from "@/src/infrastructure/files/pdf";
import { importUploadReceiptSchema } from "../schemas/import-api-response.schema";
import { readImportRequestError, type ImportRequestError } from "./read-import-request-error";

const documentFormats = ["pdf", "docx", "pptx"] as const;

export const IMPORT_DOCUMENT_ACCEPT = documentFormats.flatMap((format) => [`.${format}`, DOCUMENT_MEDIA_TYPES[format]]).join(",");
export const IMPORT_UPLOAD_ERROR = "The document upload could not be confirmed. Check the file and try again.";

type ImportUploadResult =
  | { status: "uploaded"; fileId: string }
  | { status: "unavailable"; trouble: ImportRequestError };

export function getImportDocumentFormat(file: File): DocumentFormat | null {
  if (file.size === 0 || file.size > DOCUMENT_MAX_BYTES) return null;
  if (file.type) return documentFormat(file.name, file.type);
  return documentFormats.find((candidate) => documentFormat(file.name, DOCUMENT_MEDIA_TYPES[candidate])) ?? null;
}

export async function uploadImportDocument(draftId: string, file: File, format: DocumentFormat): Promise<ImportUploadResult> {
  const fallback = { message: IMPORT_UPLOAD_ERROR };
  try {
    const response = await fetch(API_PATHS.FILES.UPLOAD_DOCUMENT(draftId), {
      method: "POST",
      headers: { "Content-Type": DOCUMENT_MEDIA_TYPES[format], "X-File-Name": encodeURIComponent(file.name) },
      body: file,
    });
    const body: unknown = await response.json();
    if (response.status !== 201) {
      return { status: "unavailable", trouble: readImportRequestError(body, fallback) };
    }
    const receipt = importUploadReceiptSchema.parse(body);
    if (documentFormat(receipt.original_filename, receipt.media_type) !== format) {
      throw new Error("Unexpected upload format.");
    }
    return { status: "uploaded", fileId: receipt.id };
  } catch {
    return { status: "unavailable", trouble: fallback };
  }
}
