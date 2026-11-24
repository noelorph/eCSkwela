export type BoundedBody =
  | { status: "valid"; bytes: Buffer<ArrayBuffer> }
  | { status: "too-large" | "incomplete" };

export async function readBoundedBody(request: Request, maxBytes: number): Promise<BoundedBody> {
  const length = request.headers.get("content-length");
  if (length !== null && !/^\d+$/.test(length)) return { status: "incomplete" };
  if (length !== null && Number(length) > maxBytes) return { status: "too-large" };
  if (!request.body || request.signal.aborted) return { status: "incomplete" };

  const reader = request.body.getReader();
  const deadline = AbortSignal.any([request.signal, AbortSignal.timeout(60_000)]);
  const cancel = () => { void reader.cancel().catch(() => undefined); };
  deadline.addEventListener("abort", cancel, { once: true });
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      // Cancelling the incoming stream can close the socket before the 413 is sent.
      if (size > maxBytes) return { status: "too-large" };
      chunks.push(chunk.value);
    }
    if (deadline.aborted || (length !== null && Number(length) !== size)) return { status: "incomplete" };
    return { status: "valid", bytes: Buffer.concat(chunks, size) };
  } catch {
    return { status: "incomplete" };
  } finally {
    deadline.removeEventListener("abort", cancel);
    reader.releaseLock();
  }
}
