import { z } from "zod";
import { readBoundedBody } from "./bounded-body.ts";

export const PDF_MEDIA_TYPE = "application/pdf";
export const DOCUMENT_MAX_BYTES = 10_485_760;
const LOOPBACK_HOST = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i;

export const pdfFilename = z.string().trim().max(255)
  .regex(/^[^/\\\p{Cc}\p{Cf}\p{Cs}]+\.pdf$/iu);

export function readPdfFilename(header: string | null): string | null {
  try {
    const name = pdfFilename.safeParse(decodeURIComponent(header ?? ""));
    return name.success ? name.data : null;
  } catch {
    return null;
  }
}

export function isSameOrigin(request: Request, configuredOrigin: string | undefined): boolean {
  if (configuredOrigin === undefined) {
    const target = new URL(request.url);
    const host = request.headers.get("host") ?? target.host;
    if (!LOOPBACK_HOST.test(target.host) || !LOOPBACK_HOST.test(host)) return false;
    configuredOrigin = URL.parse(`${target.protocol}//${host}`)?.origin;
  }
  const origin = URL.parse(configuredOrigin ?? "");
  if (!origin) return false;
  const loopback = LOOPBACK_HOST.test(origin.host);
  return origin.origin === configuredOrigin &&
    (origin.protocol === "https:" || (loopback && origin.protocol === "http:")) &&
    request.headers.get("origin") === origin.origin;
}

type PdfBody =
  | { status: "valid"; bytes: Buffer<ArrayBuffer> }
  | { status: "too-large" | "incomplete" | "invalid" };

export function hasPdfStructure(bytes: Buffer): boolean {
  if (!/^%PDF-(?:1\.[0-7]|2\.0)[\r\n]/.test(bytes.toString("latin1", 0, 12))) return false;

  // Check the final cross-reference pointer without parsing or inflating document content.
  const tail = bytes.subarray(-1024).toString("latin1");
  const trailer = /(?:^|[\r\n])startxref[\t\n\f\r ]+(\d+)[\t\n\f\r ]+%%EOF[\t\n\f\r ]*$/.exec(tail);
  if (!trailer) return false;
  const offset = Number(trailer[1]);
  if (!Number.isSafeInteger(offset) || offset < 9 || offset >= bytes.length - tail.length + trailer.index) {
    return false;
  }

  const target = bytes.toString("latin1", offset, offset + 1024);
  return /^xref[\t\n\f\r ]+\d+[\t ]+\d+/.test(target) ||
    /^\d+\s+\d+\s+obj\s*<<[\s\S]*?\/Type\s*\/XRef\b[\s\S]*?\bstream\b/.test(target);
}

export async function readPdfBody(request: Request): Promise<PdfBody> {
  const body = await readBoundedBody(request, DOCUMENT_MAX_BYTES);
  if (body.status !== "valid") return body;
  return hasPdfStructure(body.bytes) ? body : { status: "invalid" };
}

export function documentAttachment(filename: string, extension: string): string {
  const encoded = encodeURIComponent(filename).replace(/['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
  return `attachment; filename="original.${extension}"; filename*=UTF-8''${encoded}`;
}
