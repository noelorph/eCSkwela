import { afterEach, expect, test, vi } from "vitest";
import { downloadImportOriginal } from "../download-import-original";
import { getImportStatus } from "../get-import-status";
import { uploadImportDocument } from "../upload-import-document";

const draftId = "00000000-0000-4000-8000-000000000001";
const jobId = "00000000-0000-4000-8000-000000000002";
const fileId = "00000000-0000-4000-8000-000000000003";
const pdf = "%PDF-1.4\n";
const runningJob = {
  id: jobId,
  state: "running",
  failure_code: null,
  source_file_id: fileId,
  target_version_id: draftId,
  input_draft_revision: 1,
  retry_of_job_id: null,
  accepted_at: "2026-11-27T04:12:00Z",
  finished_at: null,
  extraction_run_id: null,
};

afterEach(() => vi.unstubAllGlobals());

test("NFR-PERF-03 receives the latest import for the current draft", async () => {
  vi.stubGlobal("fetch", async (url: string) => url === `/api/authoring/jobs?draftId=${draftId}`
    ? Response.json({ job: runningJob, review: null })
    : new Response(null, { status: 404 }));

  await expect(getImportStatus(draftId, undefined, new AbortController().signal)).resolves.toMatchObject({
    status: "received",
    latest: { job: { id: jobId, state: "running", target_version_id: draftId }, review: null },
  });
});

test("NFR-PERF-03 refuses status for a different draft", async () => {
  const otherDraftId = "00000000-0000-4000-8000-000000000004";
  vi.stubGlobal("fetch", async () => Response.json({
    job: { ...runningJob, target_version_id: otherDraftId },
    review: null,
  }));

  await expect(getImportStatus(draftId, jobId, new AbortController().signal)).resolves.toEqual({
    status: "unavailable",
    requiresRecheck: false,
    trouble: { message: "Import status is temporarily unavailable." },
  });
});

test("NFR-PERF-03 requires manual recheck when status access is denied", async () => {
  vi.stubGlobal("fetch", async () => Response.json({
    status: "error", code: "PERMISSION_DENIED", message: "Access denied.", request_id: "request-123",
  }, { status: 403 }));

  await expect(getImportStatus(draftId, jobId, new AbortController().signal)).resolves.toEqual({
    status: "unavailable",
    requiresRecheck: true,
    trouble: {
      message: "Sign in again with the professor account that started this import, then recheck its status.",
      request_id: "request-123",
    },
  });
});

test("FR-COURSE-03 returns the saved file ID from a matching upload receipt", async () => {
  const filename = "Binary search.pdf";
  const file = new File([pdf], filename, { type: "application/pdf" });
  vi.stubGlobal("fetch", async (url: string, options: RequestInit) => {
    if (url !== `/api/files/uploads/${draftId}` || options.method !== "POST" || options.body !== file) {
      return new Response(null, { status: 404 });
    }
    return Response.json({
      id: fileId,
      kind: "document",
      original_filename: filename,
      media_type: "application/pdf",
      byte_size: file.size,
    }, { status: 201 });
  });

  await expect(uploadImportDocument(draftId, file, "pdf")).resolves.toEqual({ status: "uploaded", fileId });
});

test("FR-COURSE-03 refuses an upload receipt for a different document format", async () => {
  vi.stubGlobal("fetch", async () => Response.json({
    id: fileId,
    kind: "document",
    original_filename: "Search.docx",
    media_type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    byte_size: pdf.length,
  }, { status: 201 }));
  const file = new File([pdf], "Search.pdf", { type: "application/pdf" });

  await expect(uploadImportDocument(draftId, file, "pdf")).resolves.toEqual({
    status: "unavailable",
    trouble: { message: "The document upload could not be confirmed. Check the file and try again." },
  });
});

test("FR-COURSE-03 returns the file field error from a rejected upload", async () => {
  vi.stubGlobal("fetch", async () => Response.json({
    status: "error", code: "INVALID_INPUT", message: "Invalid document.", request_id: "request-456",
    field_errors: { file: "Upload a supported document." },
  }, { status: 422 }));
  const file = new File([pdf], "Search.pdf", { type: "application/pdf" });

  await expect(uploadImportDocument(draftId, file, "pdf")).resolves.toEqual({
    status: "unavailable",
    trouble: { message: "Invalid document.", fileError: "Upload a supported document.", request_id: "request-456" },
  });
});

test("FR-COURSE-04 decodes the original filename after verifying the document", async () => {
  vi.stubGlobal("fetch", async () => new Response(pdf, {
    headers: {
      "content-disposition": "attachment; filename=\"original.pdf\"; filename*=UTF-8''Binary%20search.pdf",
      "content-type": "application/pdf",
      "x-original-byte-size": String(pdf.length),
    },
  }));

  const result = await downloadImportOriginal(fileId);

  expect(result.status).toBe("downloaded");
  if (result.status === "downloaded") {
    expect(result.filename).toBe("Binary search.pdf");
    await expect(result.blob.text()).resolves.toBe(pdf);
  }
});

test("FR-COURSE-04 refuses an incomplete original document", async () => {
  vi.stubGlobal("fetch", async () => new Response(pdf, {
    headers: {
      "content-disposition": "attachment; filename=\"original.pdf\"; filename*=UTF-8''Search.pdf",
      "content-type": "application/pdf",
      "x-original-byte-size": String(pdf.length + 1),
    },
  }));

  await expect(downloadImportOriginal(fileId)).resolves.toEqual({
    status: "unavailable",
    trouble: { message: "The original document could not be downloaded. Try again." },
  });
});
