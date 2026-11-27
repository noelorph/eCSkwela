import type { CourseActionState } from "@/src/features/courses/shared/types/action-state";

export const PRIVATE_FILE_HEADERS = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};

export function boundStorageResponse(
  body: ReadableStream<Uint8Array>, length: number,
): ReadableStream<Uint8Array> {
  let remaining = length;
  let lastChunk: Uint8Array | undefined;
  return body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      if (chunk.byteLength > remaining) throw new Error("Storage returned excess bytes.");
      if (chunk.byteLength === 0) return;
      remaining -= chunk.byteLength;
      // Wait for EOF before exposing the final bytes so an overlong transfer cannot succeed.
      if (remaining === 0) lastChunk = chunk;
      else controller.enqueue(chunk);
    },
    flush(controller) {
      if (remaining !== 0 || !lastChunk) throw new Error("Storage returned an incomplete file.");
      controller.enqueue(lastChunk);
    },
  }));
}

type FileError = Extract<CourseActionState, { status: "error" }>;

export function fileError(
  status: number, code: FileError["code"], message: string, fileError?: string,
): Response {
  const body: FileError = {
    status: "error", code, message, request_id: crypto.randomUUID(),
    ...(fileError ? { field_errors: { file: fileError } } : {}),
  };
  if (status >= 500) console.warn("Private file operation failed", { request_id: body.request_id, code });
  return Response.json(body, { status, headers: PRIVATE_FILE_HEADERS });
}

export function unavailableFile(): Response {
  return fileError(503, "UNAVAILABLE", "The file operation could not be confirmed. Check your saved work before trying again.");
}
