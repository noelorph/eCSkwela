import { z } from "zod";
import { getAppOrigin } from "@/src/config/env.server";
import { readCurrentAccess } from "@/src/features/accounts/access/queries/read-current-access.server";
import { isAuthProviderUnavailable } from "@/src/infrastructure/supabase/provider-errors";
import { isSameOrigin } from "@/src/infrastructure/files/pdf";
import { DOCUMENT_MEDIA_TYPES, documentFormat, readDocumentFilename } from "@/src/infrastructure/files/document-format";
import { readDocumentBody } from "@/src/infrastructure/files/document-body";
import { fileError, PRIVATE_FILE_HEADERS, unavailableFile } from "@/src/infrastructure/files/responses";
import { storeCourseFile } from "@/src/infrastructure/files/storage";

const sessionClaims = z.object({ sub: z.uuid(), session_id: z.uuid() });

export async function POST(request: Request, context: RouteContext<"/api/files/uploads/[draftId]">): Promise<Response> {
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
      return fileError(403, "PERMISSION_DENIED", "Only professors can upload course originals.");
    }
    const { client, userId } = current.access;
    const id = z.uuid().safeParse((await context.params).draftId);
    if (!id.success) return fileError(400, "INVALID_INPUT", "Open a saved course draft before uploading.");

    const draft = await client.from("course_versions")
      .select("id, course:courses!course_versions_course_id_fkey!inner(id)")
      .eq("id", id.data)
      .eq("course.professor_id", userId)
      .in("course.availability", ["draft", "published"])
      .eq("format", "text")
      .is("published_at", null)
      .maybeSingle();
    if (draft.error) return unavailableFile();
    if (!draft.data) return fileError(404, "PERMISSION_DENIED", "Open an editable text draft you own.");

    const claims = await client.auth.getClaims();
    if (isAuthProviderUnavailable(claims.error)) return unavailableFile();
    const identity = sessionClaims.safeParse(claims.data?.claims);
    if (claims.error || !identity.success || identity.data.sub !== userId) {
      return fileError(401, "AUTHENTICATION_REQUIRED", "Sign in again before uploading.");
    }

    const filename = readDocumentFilename(request.headers.get("x-file-name"));
    const format = filename && documentFormat(filename, request.headers.get("content-type"));
    if (!filename || !format) {
      return fileError(415, "INVALID_INPUT", "Choose a PDF, DOCX, or PPTX file.", "The filename and media type must agree.");
    }
    const document = await readDocumentBody(request, format);
    switch (document.status) {
      case "too-large": {
        const response = fileError(413, "INVALID_INPUT", "Choose a document no larger than 10 MiB.", "The file exceeds 10 MiB.");
        response.headers.set("Connection", "close");
        return response;
      }
      case "busy": {
        const response = fileError(503, "UNAVAILABLE", "Document processing is busy. Try uploading again in a few seconds.");
        response.headers.set("Retry-After", "3");
        return response;
      }
      case "invalid":
        return fileError(422, "INVALID_INPUT", "Choose a readable PDF, DOCX, or PPTX file.", document.reason);
      case "incomplete":
        return fileError(400, "INVALID_INPUT", "The upload was interrupted. Select the document and try again.");
    }

    const file = {
      kind: "document",
      original_filename: filename,
      media_type: DOCUMENT_MEDIA_TYPES[format],
      byte_size: document.bytes.byteLength,
    };
    const result = await storeCourseFile({
      p_owner_id: userId,
      p_session_id: identity.data.session_id,
      p_version_id: draft.data.id,
      p_kind: file.kind,
      p_original_filename: file.original_filename,
      p_media_type: file.media_type,
      p_byte_size: file.byte_size,
    }, document.bytes, request.signal);
    if (result.status === "denied") return fileError(403, "PERMISSION_DENIED", "Reopen an editable text draft and check your access.");
    if (result.status !== "saved") return unavailableFile();

    return Response.json({ id: result.fileId, ...file }, { status: 201, headers: PRIVATE_FILE_HEADERS });
  } catch {
    return unavailableFile();
  }
}
