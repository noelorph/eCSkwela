import { z } from "zod";

export const DOCUMENT_MEDIA_TYPES = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
} as const;

export type DocumentFormat = keyof typeof DOCUMENT_MEDIA_TYPES;
export const documentFilename = z.string().trim().max(255)
  .regex(/^[^/\\\p{Cc}\p{Cf}\p{Cs}]+\.(pdf|docx|pptx)$/iu);

export function documentFormat(filename: string, mediaType: string | null): DocumentFormat | null {
  if (!documentFilename.safeParse(filename).success) return null;
  const extension = filename.trim().slice(filename.trim().lastIndexOf(".") + 1).toLowerCase();
  for (const format of ["pdf", "docx", "pptx"] as const) {
    if (extension === format && mediaType?.trim().toLowerCase() === DOCUMENT_MEDIA_TYPES[format]) return format;
  }
  return null;
}

export function readDocumentFilename(header: string | null): string | null {
  try {
    return documentFilename.safeParse(decodeURIComponent(header ?? "")).data ?? null;
  } catch {
    return null;
  }
}
