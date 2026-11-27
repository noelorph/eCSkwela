import { z } from "zod";
import { readCurrentAccess } from "@/src/features/accounts/access/queries/read-current-access.server";
import { lessonMedia } from "@/src/infrastructure/files/media";
import { readByteRange } from "@/src/infrastructure/files/media-range";
import { boundStorageResponse, fileError, PRIVATE_FILE_HEADERS, unavailableFile } from "@/src/infrastructure/files/responses";
import { readAuthorizedMediaObjectKey } from "@/src/infrastructure/files/storage";
import { fetchPrivateCourseObject } from "@/src/infrastructure/supabase/privileged";

const references = z.object({ fileId: z.uuid(), lessonId: z.uuid(), enrollmentId: z.uuid().nullable() });

export async function GET(request: Request, context: RouteContext<"/api/files/[fileId]/media">): Promise<Response> {
  try {
    const current = await readCurrentAccess();
    if (current.status === "denied" && current.reason === "provider-unavailable") return unavailableFile();
    if (current.status !== "granted") {
      return fileError(401, "AUTHENTICATION_REQUIRED", "Sign in with an approved account.");
    }
    const { client, role } = current.access;
    const query = new URL(request.url).searchParams;
    const ids = references.safeParse({
      fileId: (await context.params).fileId,
      lessonId: query.get("lessonId"),
      enrollmentId: query.get("enrollmentId"),
    });
    if (!ids.success) return fileError(400, "INVALID_INPUT", "The lesson media reference is invalid.");
    const { fileId, lessonId, enrollmentId } = ids.data;
    if ((role !== "student" && role !== "professor") || (role === "student") !== (enrollmentId !== null)) {
      return fileError(403, "PERMISSION_DENIED", "Open the saved lesson to access its media.");
    }

    const metadata = await client.rpc("authorized_lesson_media", {
      p_file_id: fileId, p_lesson_id: lessonId, p_enrollment_id: enrollmentId ?? undefined,
    });
    if (metadata.error) return unavailableFile();
    if (metadata.data === null) return fileError(404, "PERMISSION_DENIED", "This lesson media is unavailable.");
    const result = lessonMedia.safeParse(metadata.data);
    if (!result.success || result.data.id !== fileId.toLowerCase()) return unavailableFile();

    const file = result.data;
    const headers = new Headers({
      ...PRIVATE_FILE_HEADERS,
      "Cache-Control": "private, no-store, no-transform",
      "Accept-Ranges": "bytes",
    });
    const rangeHeader = request.headers.get("range");
    const range = rangeHeader === null ? null : readByteRange(rangeHeader, file.byte_size);
    if (rangeHeader !== null && !range) {
      headers.set("Content-Range", `bytes */${file.byte_size}`);
      return new Response(null, { status: 416, headers });
    }

    const status = range ? 206 : 200;
    const length = range ? range.end - range.start + 1 : file.byte_size;
    const contentRange = range ? `bytes ${range.start}-${range.end}/${file.byte_size}` : null;
    const objectKey = await readAuthorizedMediaObjectKey(file.id, file.kind);
    if (!objectKey) return unavailableFile();
    const object = await fetchPrivateCourseObject(objectKey, request.signal,
      range ? `bytes=${range.start}-${range.end}` : undefined);
    const upstreamType = object.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
    const upstreamLength = object.headers.get("content-length");
    const upstreamEncoding = object.headers.get("content-encoding")?.trim().toLowerCase();
    const storedEncoding = object.headers.get("sb-content-encoding")?.trim().toLowerCase();
    if (object.status !== status || upstreamType !== file.media_type ||
      object.headers.get("content-range") !== contentRange ||
      (upstreamEncoding !== undefined && upstreamEncoding !== "identity") ||
      (storedEncoding !== undefined && storedEncoding !== "identity") ||
      (upstreamLength !== null && upstreamLength !== String(length)) || !object.body) {
      await object.body?.cancel();
      return unavailableFile();
    }

    headers.set("Content-Type", file.media_type === "text/vtt" ? "text/vtt; charset=utf-8" : file.media_type);
    headers.set("Content-Disposition", "inline");
    if (contentRange) headers.set("Content-Range", contentRange);
    return new Response(boundStorageResponse(object.body, length), { status, headers });
  } catch {
    return unavailableFile();
  }
}
