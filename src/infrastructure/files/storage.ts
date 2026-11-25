import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import type { Database } from "@/src/infrastructure/supabase/database.types";
import { createPrivilegedClient } from "@/src/infrastructure/supabase/privileged";
import { DOCUMENT_MAX_BYTES } from "./pdf";
import { DOCUMENT_MEDIA_TYPES, documentFilename, documentFormat } from "./document-format";

const BUCKET = "private-course-files";
type UploadArgs = Omit<Database["public"]["Functions"]["begin_course_file_upload"]["Args"], "p_content_sha256">;
const mediaObjectKey = z.string().regex(/^media\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
const uploadReceipt = z.tuple([z.object({ file_id: z.uuid(), object_key: z.string(), committed: z.boolean() })]);

export const documentSource = z.object({
  id: z.uuid(),
  kind: z.literal("document"),
  original_filename: documentFilename,
  media_type: z.enum(DOCUMENT_MEDIA_TYPES),
  byte_size: z.number().int().positive().max(DOCUMENT_MAX_BYTES),
}).refine((file) => documentFormat(file.original_filename, file.media_type) !== null);

type TransferResult = { status: "saved"; fileId: string } | { status: "denied" | "unavailable" };

export async function storeCourseFile(args: UploadArgs, bytes: Buffer, signal: AbortSignal): Promise<TransferResult> {
  if (signal.aborted || bytes.byteLength !== args.p_byte_size) return { status: "unavailable" };

  const client = createPrivilegedClient();
  const receipt = await client.rpc("begin_course_file_upload", {
    ...args,
    p_content_sha256: createHash("sha256").update(bytes).digest("hex"),
  });
  if (receipt.error) return { status: receipt.error.code === "42501" ? "denied" : "unavailable" };
  const parsed = uploadReceipt.safeParse(receipt.data);
  if (!parsed.success || signal.aborted) return { status: "unavailable" };
  const [{ file_id: fileId, object_key: key, committed }] = parsed.data;
  const keyMatches = args.p_kind === "document"
    ? key === `${args.p_owner_id.toLowerCase()}/${fileId}`
    : mediaObjectKey.safeParse(key).success;
  if (!keyMatches) return { status: "unavailable" };
  if (committed) return { status: "saved", fileId };

  const bucket = client.storage.from(BUCKET);
  const uploaded = await bucket.upload(key, bytes, {
    upsert: false,
    contentType: args.p_media_type,
    headers: { "cache-control": "private, no-store" },
  }).then((result) => !result.error, () => false);
  if (signal.aborted) return { status: "unavailable" };
  if (!uploaded) {
    // A concurrent attempt or a lost response may leave the intended bytes at this key.
    const existing = await bucket.download(key, {}, { cache: "no-store", signal });
    if (existing.error || existing.data.type.split(";", 1)[0] !== args.p_media_type ||
      existing.data.size !== bytes.byteLength || !Buffer.from(await existing.data.arrayBuffer()).equals(bytes)) {
      return { status: "unavailable" };
    }
  }

  // The worker retires expired receipts before removing their objects. A retry can still own this key.
  if (signal.aborted) return { status: "unavailable" };
  const finalizeArgs = { ...args, p_id: fileId };
  const finalizeFile = async () => args.p_kind === "document"
    ? client.rpc("finalize_source_file", finalizeArgs)
    : client.rpc("finalize_lesson_media", { ...finalizeArgs, p_object_key: key });
  const first = await finalizeFile().catch(() => null);
  if (first?.data === fileId) return { status: "saved", fileId };
  if (first?.error?.code === "42501") return { status: "denied" };
  if (signal.aborted || first?.error?.code === "23503" || first?.error?.code === "PT409") {
    return { status: "unavailable" };
  }

  // Replay a lost finalization response against the same identity.
  const replay = await finalizeFile().catch(() => null);
  return replay?.data === fileId ? { status: "saved", fileId } : { status: "unavailable" };
}

export async function openOriginal(ownerId: string, fileId: string, signal: AbortSignal): Promise<ReadableStream | null> {
  const bucket = createPrivilegedClient().storage.from(BUCKET);
  const key = `${ownerId}/${fileId}`;
  const download = await bucket.download(key, {}, { cache: "no-store", signal }).asStream();
  return download.error ? null : download.data;
}

export async function readAuthorizedMediaObjectKey(fileId: string, kind: "video" | "caption"): Promise<string | null> {
  const result = await createPrivilegedClient().from("source_files").select("object_key")
    .eq("id", fileId).eq("kind", kind).maybeSingle();
  if (result.error) return null;
  return mediaObjectKey.safeParse(result.data?.object_key).data ?? null;
}
