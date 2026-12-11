import { describe, expect, it, vi } from "vitest";
import { API_PATHS } from "@/src/config/api-paths";
import { DOCUMENT_MAX_BYTES, isSameOrigin, readPdfBody, readPdfFilename } from "../files/pdf";

function requestFor(body: ReadableStream, headers?: HeadersInit, signal?: AbortSignal): Request {
  const init = { method: "POST", duplex: "half", body, headers, signal };
  return new Request(`http://127.0.0.1:3100${API_PATHS.FILES.UPLOAD_DOCUMENT("id")}`, init);
}

function pdfBytes(size: number): Buffer<ArrayBuffer> {
  const prefix = "%PDF-1.7\n";
  const xref = "xref\n0 1\n0000000000 65535 f \n";
  const suffix = `${xref}trailer\n<< /Size 1 >>\nstartxref\n00000000\n%%EOF\n`;
  const offset = size - suffix.length;
  return Buffer.from(prefix + " ".repeat(offset - prefix.length) +
    suffix.replace("00000000\n", `${String(offset).padStart(8, "0")}\n`));
}

describe("FR-COURSE-03 private upload input", () => {
  it("accepts an exact-limit PDF without Content-Length", async () => {
    const bytes = pdfBytes(DOCUMENT_MAX_BYTES);
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(bytes.subarray(0, bytes.length - 1));
        controller.enqueue(bytes.subarray(-1));
        controller.close();
      },
    });
    const result = await readPdfBody(requestFor(stream));
    expect(result.status).toBe("valid");
    if (result.status === "valid") expect(result.bytes.equals(bytes)).toBe(true);
  });

  it.each([undefined, "1"])("stops over-limit streaming with Content-Length %s", async (length) => {
    const cancel = vi.fn();
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array(DOCUMENT_MAX_BYTES));
        controller.enqueue(new Uint8Array(1));
      },
      cancel,
    });
    const request = requestFor(stream, length ? { "Content-Length": length } : undefined);
    await expect(readPdfBody(request))
      .resolves.toEqual({ status: "too-large" });
    expect(cancel).not.toHaveBeenCalled();
    expect(request.body?.locked).toBe(false);
  });

  it("rejects a header-only PDF and a dishonest length on a valid PDF prefix", async () => {
    const incomplete = { method: "POST", body: "%PDF-1.7\n" };
    await expect(readPdfBody(new Request("http://localhost", incomplete))).resolves.toEqual({ status: "invalid" });

    const bytes = pdfBytes(192);
    const wrongLength = { method: "POST", body: bytes, headers: { "Content-Length": "193" } };
    await expect(readPdfBody(new Request("http://localhost", wrongLength))).resolves.toEqual({ status: "incomplete" });
  });

  it("rejects a PDF prefix after the client aborts", async () => {
    const abort = new AbortController();
    const cancel = vi.fn();
    const stream = new ReadableStream({
      start(controller) { controller.enqueue(pdfBytes(192)); },
      cancel,
    });
    const pending = readPdfBody(requestFor(stream, undefined, abort.signal));
    abort.abort();
    await expect(pending).resolves.toEqual({ status: "incomplete" });
    expect(cancel).toHaveBeenCalledOnce();
  });

  it("requires the exact configured origin regardless of forwarded headers", () => {
    const url = "http://127.0.0.1:3100";
    const submission = (origin?: string) => new Request(url, {
      headers: { ...(origin ? { Origin: origin } : {}), "X-Forwarded-Host": "wrong.example" },
    });

    expect(isSameOrigin(submission(url), url)).toBe(true);
    expect(isSameOrigin(submission("https://app.example"), "https://app.example")).toBe(true);
    expect(isSameOrigin(submission("https://wrong.example"), url)).toBe(false);
    expect(isSameOrigin(submission(), url)).toBe(false);
    expect(isSameOrigin(submission(url), "")).toBe(false);
    expect(isSameOrigin(submission(url), url + "/")).toBe(false);
    expect(isSameOrigin(submission("http://app.example"), "http://app.example")).toBe(false);
  });

  it("allows an unconfigured loopback origin and requires explicit HTTPS for a public origin", () => {
    const loopback = "http://127.0.0.1:3100";
    const publicOrigin = "https://app.example";
    const request = (url: string, origin: string, host?: string) => new Request(url, {
      headers: { Origin: origin, ...(host ? { Host: host } : {}) },
    });
    expect(isSameOrigin(request(loopback, loopback), undefined)).toBe(true);
    expect(isSameOrigin(request("http://localhost:3100", loopback, "127.0.0.1:3100"), undefined)).toBe(true);
    expect(isSameOrigin(request(loopback, "http://127.0.0.1:3101"), undefined)).toBe(false);
    expect(isSameOrigin(request(loopback, loopback, "app.example"), undefined)).toBe(false);
    expect(isSameOrigin(request(publicOrigin, loopback, "127.0.0.1:3100"), undefined)).toBe(false);
    expect(isSameOrigin(request(publicOrigin, publicOrigin), undefined)).toBe(false);
    expect(isSameOrigin(request(publicOrigin, publicOrigin), publicOrigin)).toBe(true);
  });

  it("decodes the submitted basename and rejects paths and unsafe characters", () => {
    expect(readPdfFilename(encodeURIComponent("Leçon (week 1).PDF"))).toBe("Leçon (week 1).PDF");
    for (const name of ["../test.pdf", "dir\\test.pdf", "test\r.pdf", ".pdf", "file.txt"]) {
      expect(readPdfFilename(encodeURIComponent(name))).toBeNull();
    }
  });
});
