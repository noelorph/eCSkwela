import { z } from "zod";
import { getAppOrigin } from "@/src/config/env.server";
import { readCurrentAccess } from "@/src/features/accounts/access/queries/read-current-access.server";
import { isAuthProviderUnavailable } from "@/src/infrastructure/supabase/provider-errors";
import { readBoundedBody } from "@/src/infrastructure/files/bounded-body";
import { isLessonMedia, MEDIA_MAX_BYTES, readMediaUpload } from "@/src/infrastructure/files/media";
import { isSameOrigin } from "@/src/infrastructure/files/pdf";
import { fileError, PRIVATE_FILE_HEADERS, unavailableFile } from "@/src/infrastructure/files/responses";
import { storeCourseFile } from "@/src/infrastructure/files/storage";

const sessionClaims = z.object({ sub: z.uuid(), session_id: z.uuid() });

export async function POST(request: Request, context: RouteContext<"/api/files/uploads/[draftId]/media">): Promise<Response> {
  if (!isSameOrigin(request, getAppOrigin())) {
    return fileError(403, "PERMISSION_DENIED", "Submit the file from the course editor.");
  }

  try {
    const current = await readCurrentAccess();
    if (current.status === "denied" && current.reason === "provider-unavailable") return unavailableFile();
    if (current.status !== "granted") {
      return fileError(401, "AUTHENTICATION_REQUIRED", "Sign in with an approved professor account.");
    }
    if (current.access.role !== "professor") {
      return fileError(403, "PERMISSION_DENIED", "Only professors can upload lesson media.");
    }
    const { client, userId } = current.access;
    const id = z.uuid().safeParse((await context.params).draftId);
    if (!id.success) return fileError(400, "INVALID_INPUT", "Open a saved video draft before uploading.");

    const draft = await client.from("course_versions")
      .select("id, course:courses!course_versions_course_id_fkey!inner(id)")
      .eq("id", id.data)
      .eq("course.professor_id", userId)
      .in("course.availability", ["draft", "published"])
      .eq("format", "video")
      .is("published_at", null)
      .maybeSingle();
    if (draft.error) return unavailableFile();
    if (!draft.data) return fileError(404, "PERMISSION_DENIED", "Open an editable video draft you own.");

    const claims = await client.auth.getClaims();
    if (isAuthProviderUnavailable(claims.error)) return unavailableFile();
    const identity = sessionClaims.safeParse(claims.data?.claims);
    if (claims.error || !identity.success || identity.data.sub !== userId) {
      return fileError(401, "AUTHENTICATION_REQUIRED", "Sign in again before uploading.");
    }

    const upload = readMediaUpload(request.headers);
    if (!upload) return fileError(415, "INVALID_INPUT", "Choose an MP4 video or WebVTT caption file.", "Check the file name and type.");

    const body = await readBoundedBody(request, MEDIA_MAX_BYTES);
    if (body.status === "too-large") {
      const response = fileError(413, "INVALID_INPUT", "Choose a file no larger than 25 MiB.", "The file exceeds 25 MiB.");
      response.headers.set("Connection", "close");
      return response;
    }
    if (body.status !== "valid") {
      return fileError(400, "INVALID_INPUT", "The upload was interrupted. Select the file and try again.");
    }
    if (!isLessonMedia(upload.format, body.bytes)) {
      return fileError(422, "INVALID_INPUT", "The file structure is invalid.",
        upload.format.kind === "video"
          ? "Choose a non-fragmented MP4 encoded as H.264."
          : "Choose a WebVTT file with valid times and readable caption text.");
    }

    const file = {
      kind: upload.format.kind,
      original_filename: upload.filename,
      media_type: upload.format.media_type,
      byte_size: body.bytes.byteLength,
    };
    const result = await storeCourseFile({
      p_owner_id: userId,
      p_session_id: identity.data.session_id,
      p_version_id: draft.data.id,
      p_kind: file.kind,
      p_original_filename: file.original_filename,
      p_media_type: file.media_type,
      p_byte_size: file.byte_size,
    }, body.bytes, request.signal);
    if (result.status === "denied") return fileError(403, "PERMISSION_DENIED", "Reopen an editable video draft and check your access.");
    if (result.status !== "saved") return unavailableFile();

    return Response.json({ id: result.fileId, ...file }, { status: 201, headers: PRIVATE_FILE_HEADERS });
  } catch {
    return unavailableFile();
  }
}
