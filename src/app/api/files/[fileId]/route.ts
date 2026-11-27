import { z } from "zod";
import { readCurrentAccess } from "@/src/features/accounts/access/queries/read-current-access.server";
import { documentFormat } from "@/src/infrastructure/files/document-format";
import { documentAttachment } from "@/src/infrastructure/files/pdf";
import { boundStorageResponse, fileError, PRIVATE_FILE_HEADERS, unavailableFile } from "@/src/infrastructure/files/responses";
import { openOriginal, documentSource } from "@/src/infrastructure/files/storage";

export async function GET(request: Request, context: RouteContext<"/api/files/[fileId]">): Promise<Response> {
  try {
    const current = await readCurrentAccess();
    if (current.status === "denied" && current.reason === "provider-unavailable") return unavailableFile();
    if (current.status !== "granted") {
      return fileError(401, "AUTHENTICATION_REQUIRED", "Sign in with an approved professor account.");
    }
    if (current.access.role !== "professor") {
      return fileError(403, "PERMISSION_DENIED", "Only the owning professor can open this original.");
    }

    const id = z.uuid().safeParse((await context.params).fileId);
    if (!id.success) return fileError(400, "INVALID_INPUT", "The file reference is invalid.");
    const { client, userId } = current.access;
    const metadata = await client.rpc("authorized_source_file", { p_file_id: id.data });
    if (metadata.error) return unavailableFile();
    if (metadata.data === null) return fileError(404, "PERMISSION_DENIED", "This original is unavailable.");
    const file = documentSource.safeParse(metadata.data);
    if (!file.success || file.data.id !== id.data.toLowerCase()) return unavailableFile();

    const format = documentFormat(file.data.original_filename, file.data.media_type);
    if (!format) return unavailableFile();

    const stream = await openOriginal(userId, file.data.id, request.signal);
    if (!stream) return unavailableFile();
    return new Response(boundStorageResponse(stream, file.data.byte_size), { headers: {
      ...PRIVATE_FILE_HEADERS,
      "Content-Type": file.data.media_type,
      "Content-Length": String(file.data.byte_size),
      "X-Original-Byte-Size": String(file.data.byte_size),
      "Content-Disposition": documentAttachment(file.data.original_filename, format),
    } });
  } catch {
    return unavailableFile();
  }
}
