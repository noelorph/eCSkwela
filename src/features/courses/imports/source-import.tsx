"use client";

import { useEffect, useEffectEvent, useId, useRef, useState, type Dispatch, type FormEvent, type Ref, type SetStateAction } from "react";
import { z } from "zod";
import {
  cancelCourseImport, confirmCourseImport, retryCourseImport, saveCourseImportCorrections, startCourseImport,
} from "./actions";
import { CourseFailureReference } from "@/src/features/courses/course-action-form";
import { Field } from "@/src/components/ui/field";
import type { DraftLessonInput } from "@/src/features/courses/authoring/schemas/course-draft.schema";
import { ExtractionJobStatus, ExtractionReview } from "@/src/infrastructure/processing/import-contract";
import type { CourseImport, ImportError, retryImportInput, startImportInput } from "@/src/infrastructure/processing/import-contract";
import { DOCUMENT_MEDIA_TYPES, documentFilename, documentFormat, readDocumentFilename } from "@/src/infrastructure/files/document-format";
import { DOCUMENT_MAX_BYTES } from "@/src/infrastructure/files/pdf";
import { SOURCE_METHOD_LABELS, sourceLocation } from "./lesson-source-details";
import { buttonClass } from "@/src/components/ui/button";
import { formClasses } from "@/src/components/ui/field";

const importStatus = z.object({ job: ExtractionJobStatus, review: ExtractionReview.nullable() });
const documentFormats = ["pdf", "docx", "pptx"] as const;
const acceptedDocuments = documentFormats.flatMap((format) => [`.${format}`, DOCUMENT_MEDIA_TYPES[format]]).join(",");
const uploadReceipt = z.object({
  id: z.uuid(),
  kind: z.literal("document"),
  original_filename: documentFilename,
  media_type: z.enum(DOCUMENT_MEDIA_TYPES),
  byte_size: z.number().int().positive().max(DOCUMENT_MAX_BYTES),
});
const routeError = z.object({
  message: z.string(),
  request_id: z.string(),
  field_errors: z.object({ file: z.string().optional() }).optional(),
});

type Trouble = { message: string; request_id?: string };
type Admission = z.infer<typeof startImportInput>;
type Corrections = Record<string, string>;
type StatusTrouble = { trouble: Trouble; requiresRecheck: boolean };
type StatusCheck = { status: "received"; latest: CourseImport | null } | ({ status: "unavailable" } & StatusTrouble);
type DeferredLatest = "new-import" | "review-changed";
type ReviewIntent = "save" | "confirm";
type UseSource = (text: string, segmentId: string, reviewRevision: number) => void;
type SourceReference = NonNullable<DraftLessonInput["source_ref"]>;
type TrackedImport = {
  jobId: string;
  fileId: string;
  snapshot: CourseImport | null;
};

const failureMessages = {
  invalid_input: "The document could not be processed. Choose another readable document.",
  unreadable: "No readable text was found. Choose another document or enter the lesson text manually.",
  temporary_failure: "Processing is temporarily unavailable. You can retry with the saved original.",
  cancelled: "This import was cancelled. You can retry with the saved original.",
  stale_draft: "The saved draft changed during processing. Retry to use the current saved draft.",
  access_lost: "Processing stopped because access to this draft changed.",
  timed_out: "Processing timed out. You can retry with the saved original.",
} satisfies Record<NonNullable<ExtractionJobStatus["failure_code"]>, string>;

const statusMessages = {
  queued: "Queued",
  running: "Processing",
  succeeded: "Ready to review",
  failed: "Failed",
} satisfies Record<ExtractionJobStatus["state"], string>;

function isTerminal(snapshot: CourseImport | null): boolean {
  return snapshot?.job.state === "succeeded" || snapshot?.job.state === "failed";
}

function trackImport(snapshot: CourseImport): TrackedImport {
  return { jobId: snapshot.job.id, fileId: snapshot.job.source_file_id, snapshot };
}

function moveFocusIfNeeded(from: HTMLElement | null, to: HTMLElement | null) {
  if (from && document.activeElement === from) to?.focus();
}

const warningMessages: Record<string, string> = {
  invalid_pdf: "The PDF could not be read.",
  pdf_page_limit: "The PDF exceeds the 30-page limit.",
  pdf_parser_limit: "The PDF exceeds the processing limit.",
  pdf_character_limit: "The extracted text exceeds the 100,000-character limit.",
  pdf_parser_warning: "Check the extracted text against the original to make sure it is complete.",
  unreadable_page: "Text could not be recovered from this page.",
  invalid_office_document: "The Office document could not be read.",
  protected_document: "Remove the document protection before importing it.",
  office_expansion_limit: "The expanded document exceeds the 100 MiB limit.",
  pptx_slide_limit: "The presentation exceeds the 50-slide limit.",
  document_byte_limit: "The document exceeds the 10 MiB limit.",
  document_character_limit: "The extracted text exceeds the 100,000-character limit.",
  office_parser_warning: "Check the extracted text against the original to make sure it is complete.",
  unreadable_slide: "Text could not be recovered from this slide.",
  unreadable_section: "Text could not be recovered from this section.",
  unreadable_image: "Text could not be recovered from an image. Check the original.",
};

function warningMessage(code: string): string {
  return Object.hasOwn(warningMessages, code) ? warningMessages[code] : "Check the extracted text against the original.";
}

function ImportWarnings({ warnings, id }: { warnings: string[]; id?: string }) {
  if (!warnings.length) return null;
  return (
    <ul id={id} className="list-disc space-y-1 pl-5 text-sm [overflow-wrap:anywhere]">
      {warnings.map((warning, index) => <li key={index}>{warningMessage(warning)}</li>)}
    </ul>
  );
}

function readTrouble(body: unknown, fallback: Trouble): Trouble {
  const parsed = routeError.safeParse(body);
  return parsed.success
    ? { message: parsed.data.field_errors?.file ?? parsed.data.message, request_id: parsed.data.request_id }
    : fallback;
}

function ImportTrouble({ trouble }: { trouble: Trouble }) {
  return (
    <div className="phase-one-error-summary">
      <p role="alert">{trouble.message}</p>
      {trouble.request_id && <CourseFailureReference reference={trouble.request_id} />}
    </div>
  );
}

async function readStatus(draftId: string, jobId: string | undefined, signal: AbortSignal): Promise<StatusCheck> {
  const fallback = { message: "Import status is temporarily unavailable." };
  try {
    const path = jobId ? `/api/authoring/jobs/${jobId}` : `/api/authoring/jobs?draftId=${draftId}`;
    const response = await fetch(path, { cache: "no-store", signal });
    if (!response.ok) {
      const trouble = readTrouble(await response.json().catch(() => null), fallback);
      const requiresRecheck = [401, 403, 404].includes(response.status);
      return {
        status: "unavailable", requiresRecheck,
        trouble: requiresRecheck
          ? { ...trouble, message: "Sign in again with the professor account that started this import, then recheck its status." }
          : response.status === 503 ? { ...trouble, message: fallback.message } : trouble,
      };
    }
    const latest = importStatus.nullable().parse(await response.json());
    if ((jobId && latest?.job.id !== jobId) || (latest && latest.job.target_version_id !== draftId)) {
      throw new Error("Unexpected import response.");
    }
    return { status: "received", latest };
  } catch {
    return { status: "unavailable", requiresRecheck: false, trouble: fallback };
  }
}

async function readOriginalDocument(response: Response): Promise<{ filename: string; blob: Blob }> {
  const disposition = response.headers.get("content-disposition") ?? "";
  const attachment = /^attachment; filename="original\.(pdf|docx|pptx)"; filename\*=UTF-8''([^;]+)$/.exec(disposition);
  const filename = readDocumentFilename(attachment?.[2] ?? null);
  const format = filename && documentFormat(filename, response.headers.get("content-type"));
  const length = response.headers.get("x-original-byte-size") ?? "";
  const expectedBytes = Number(length);
  if (!filename || !format || format !== attachment?.[1] || !response.body ||
      !/^[1-9]\d*$/.test(length) || expectedBytes > DOCUMENT_MAX_BYTES) {
    throw new Error("Unexpected original document response.");
  }

  const reader = response.body.getReader();
  const chunks: BlobPart[] = [];
  let size = 0;
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > expectedBytes) throw new Error("Original document is larger than expected.");
      chunks.push(chunk.value);
    }
  } finally {
    reader.releaseLock();
  }
  if (size !== expectedBytes) throw new Error("Original document is incomplete.");
  const blob = new Blob(chunks, { type: DOCUMENT_MEDIA_TYPES[format] });
  const signature = format === "pdf" ? "%PDF-" : "PK\x03\x04";
  if (await blob.slice(0, signature.length).text() !== signature) throw new Error("Unexpected original document header.");
  return { filename, blob };
}

export function SourceImport({ draftId, draftRevision, initialImport, isVisible,
  sourceConflictId, sourceToUpdate, onUseSource, isSavingDraft }: {
  draftId: string;
  draftRevision: number;
  initialImport: CourseImport | ImportError | null;
  isVisible: boolean;
  sourceConflictId?: string;
  sourceToUpdate?: SourceReference;
  onUseSource: UseSource;
  isSavingDraft: boolean;
}) {
  const headingId = useId();
  const fileId = useId();
  const statusRegion = useRef<HTMLDivElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const recheckButton = useRef<HTMLButtonElement>(null);
  const reviewRegion = useRef<HTMLElement>(null);
  const needsLatest = useRef(Boolean(initialImport && "status" in initialImport));
  const retryRequest = useRef<z.infer<typeof retryImportInput> | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [admission, setAdmission] = useState<Admission | null>(null);
  const [tracked, setTracked] = useState<TrackedImport | null>(
    initialImport && "job" in initialImport ? trackImport(initialImport) : null,
  );
  const [statusError, setStatusError] = useState<StatusTrouble | null>(
    initialImport && "status" in initialImport ? { trouble: initialImport, requiresRecheck: false } : null,
  );
  const [deferredLatest, setDeferredLatest] = useState<DeferredLatest | null>(null);
  const [busy, setBusy] = useState<"uploading" | "queuing" | "cancelling" | "retrying" | null>(null);
  const [reviewPending, setReviewPending] = useState<ReviewIntent | null>(null);
  const [error, setError] = useState<Trouble | null>(null);
  const [isRechecking, setIsRechecking] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<Trouble | null>(null);
  const [edits, setEdits] = useState<Corrections>({});
  const [refreshedSourceConflict, setRefreshedSourceConflict] = useState<string>();
  const { jobId, snapshot, fileId: originalId } = tracked ?? {};
  const state = snapshot?.job.state ?? (tracked ? "queued" : null);
  const isActive = state === "queued" || state === "running";
  const requiresRecheck = statusError?.requiresRecheck ?? false;
  const hasEdits = Object.keys(edits).length > 0;
  const isMutating = Boolean(busy || reviewPending);
  const needsSourceRefresh = Boolean(sourceConflictId && refreshedSourceConflict !== sourceConflictId);
  const canStart = Boolean(file) && !isMutating && !isActive && !requiresRecheck &&
    !hasEdits && !deferredLatest && !isDownloading;
  const failure = snapshot?.job.failure_code;
  const review = snapshot?.review;
  const offersRetry = failure === "temporary_failure" || failure === "timed_out" ||
    failure === "stale_draft" || failure === "cancelled";
  const offersReplacement = failure === "invalid_input" || failure === "unreadable";
  const canRetry = offersRetry && !isMutating && !requiresRecheck && !hasEdits && !deferredLatest && !isDownloading;
  const deferLatest = useEffectEvent((latest: CourseImport | null): DeferredLatest | null => {
    if (!hasEdits) return null;
    if (latest?.job.id !== jobId) return "new-import";
    if (latest?.review?.review_revision !== review?.review_revision ||
        latest?.review?.confirmed_revision !== review?.confirmed_revision) return "review-changed";
    return null;
  });
  const canReceiveStatus = useEffectEvent(() => isVisible && !isMutating);

  useEffect(() => {
    if (!isVisible) {
      // Reentry checks the draft once before resuming polling a specific job.
      needsLatest.current = true;
      return;
    }
    if (isMutating || (requiresRecheck && !isRechecking)) return;
    if ((deferredLatest && !hasEdits) || (needsSourceRefresh && !deferredLatest)) needsLatest.current = true;
    if (!needsLatest.current && (!jobId || !isActive)) return;

    let currentJob = jobId;
    let checkingLatest = needsLatest.current;
    let checkingManually = isRechecking;
    let inFlight: AbortController | undefined;
    let timer: number | undefined;
    let done = false;

    function isAvailable() {
      return document.visibilityState === "visible" && navigator.onLine;
    }

    async function poll() {
      if (done || inFlight || !isAvailable() || !canReceiveStatus()) return;
      const request = new AbortController();
      inFlight = request;
      try {
        const result = await readStatus(
          draftId, checkingLatest ? undefined : currentJob, AbortSignal.any([request.signal, AbortSignal.timeout(10_000)]),
        );
        if (request.signal.aborted || !isAvailable() || !canReceiveStatus()) return;
        if (result.status === "unavailable") {
          done = checkingLatest || checkingManually || result.requiresRecheck;
          if (done) moveFocusIfNeeded(cancelButton.current, statusRegion.current);
          setStatusError({ trouble: result.trouble, requiresRecheck: done });
        } else {
          const { latest } = result;
          const pendingLatest = checkingLatest ? deferLatest(latest) : null;
          if (checkingLatest) {
            needsLatest.current = false;
            setDeferredLatest(pendingLatest);
            if (sourceConflictId) setRefreshedSourceConflict(sourceConflictId);
          }
          if (!pendingLatest) {
            const previousJob = currentJob;
            if (checkingLatest) {
              setTracked(latest ? trackImport(latest) : null);
              if (latest?.job.id !== previousJob) {
                if (reviewRegion.current?.contains(document.activeElement)) statusRegion.current?.focus();
                setError(null);
                setDownloadError(null);
              }
            } else if (latest) {
              setTracked((current) => current && current.jobId === previousJob && !isTerminal(current.snapshot)
                ? trackImport(latest) : current);
            }
            currentJob = latest?.job.id;
            if (previousJob !== currentJob || isTerminal(latest)) {
              moveFocusIfNeeded(cancelButton.current, statusRegion.current);
            }
          }
          done = Boolean(pendingLatest) || !latest || isTerminal(latest);
          checkingLatest = false;
          setStatusError(null);
          if (checkingManually) moveFocusIfNeeded(recheckButton.current, statusRegion.current);
        }
        if (checkingManually) {
          checkingManually = false;
          setIsRechecking(false);
        }
        if (done) window.clearInterval(timer);
        else if (timer === undefined) timer = window.setInterval(() => { void poll(); }, 2_000);
      } finally {
        if (inFlight === request) inFlight = undefined;
      }
    }

    function updatePolling() {
      window.clearInterval(timer);
      timer = undefined;
      if (!done && isAvailable()) {
        if (checkingLatest || checkingManually) void poll();
        else timer = window.setInterval(() => { void poll(); }, 2_000);
      } else {
        inFlight?.abort();
        inFlight = undefined;
      }
    }

    updatePolling();
    document.addEventListener("visibilitychange", updatePolling);
    window.addEventListener("online", updatePolling);
    window.addEventListener("offline", updatePolling);
    return () => {
      window.clearInterval(timer);
      inFlight?.abort();
      document.removeEventListener("visibilitychange", updatePolling);
      window.removeEventListener("online", updatePolling);
      window.removeEventListener("offline", updatePolling);
    };
  }, [deferredLatest, draftId, hasEdits, isActive, isMutating, isRechecking, isVisible, jobId,
    needsSourceRefresh, requiresRecheck, sourceConflictId]);

  async function cancelImport(button: HTMLButtonElement) {
    if (!jobId || !isActive || requiresRecheck || busy) return;
    const message = "Cancellation could not be confirmed. Check the import status and try again if it is still active.";
    setBusy("cancelling");
    setError(null);
    try {
      const result = await cancelCourseImport({ jobId });
      if (result.status === "error") {
        setError(result.code === "UNAVAILABLE" ? { ...result, message } : result);
        return;
      }
      const latest = result.import;
      if (latest.job.id !== jobId || latest.job.target_version_id !== draftId || !isTerminal(latest)) {
        throw new Error("Unexpected cancellation response.");
      }
      moveFocusIfNeeded(button, statusRegion.current);
      setTracked((current) => current?.jobId === jobId && !isTerminal(current.snapshot)
        ? trackImport(latest) : current);
      setStatusError(null);
    } catch {
      setError({ message });
    } finally {
      setBusy(null);
    }
  }

  async function retryImport(button: HTMLButtonElement) {
    if (!jobId || !originalId || !canRetry) return;
    const message = "The retry could not be confirmed. Select Retry import again to check the same request.";
    // A lost response can still have committed admission for this exact request.
    const request = retryRequest.current?.jobId === jobId ? retryRequest.current
      : { jobId, draftId, draftRevision, fileId: originalId, requestKey: crypto.randomUUID() };
    retryRequest.current = request;
    setBusy("retrying");
    setError(null);
    try {
      const result = await retryCourseImport(request);
      if (result.status === "error") {
        if (result.code !== "UNAVAILABLE") retryRequest.current = null;
        setError(result.code === "UNAVAILABLE" ? { ...result, message } : result);
        return;
      }
      retryRequest.current = null;
      moveFocusIfNeeded(button, statusRegion.current);
      setTracked({ jobId: result.jobId, fileId: originalId, snapshot: null });
      setStatusError(null);
      setDownloadError(null);
    } catch {
      setError({ message });
    } finally {
      setBusy(null);
    }
  }

  async function downloadOriginal() {
    if (!originalId || busy || isDownloading) return;
    const request = new AbortController();
    const fallback = { message: "The original document could not be downloaded. Try again." };
    setIsDownloading(true);
    setDownloadError(null);
    try {
      const response = await fetch(`/api/files/${originalId}`, {
        cache: "no-store",
        credentials: "same-origin",
        redirect: "error",
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(60_000)]),
      });
      if (response.status !== 200) {
        setDownloadError(readTrouble(await response.json().catch(() => null), fallback));
        return;
      }
      const { filename, blob } = await readOriginalDocument(response);
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = filename;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1_000);
    } catch {
      setDownloadError(fallback);
    } finally {
      request.abort();
      setIsDownloading(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || !canStart) return;
    const form = event.currentTarget;
    setError(null);
    const format = file.type ? documentFormat(file.name, file.type)
      : documentFormats.find((candidate) => documentFormat(file.name, DOCUMENT_MEDIA_TYPES[candidate]));
    if (!format || file.size === 0 || file.size > DOCUMENT_MAX_BYTES) {
      setError({ message: "Choose a nonempty PDF, DOCX, or PPTX file up to 10 MiB." });
      return;
    }

    let request = admission;
    setBusy(request ? "queuing" : "uploading");
    try {
      if (!request) {
        const response = await fetch(`/api/files/uploads/${draftId}`, {
          method: "POST",
          headers: { "Content-Type": DOCUMENT_MEDIA_TYPES[format], "X-File-Name": encodeURIComponent(file.name) },
          body: file,
        });
        const body: unknown = await response.json();
        if (response.status !== 201) {
          setError(readTrouble(body, { message: "The document upload could not be confirmed. Check the file and try again." }));
          return;
        }
        const receipt = uploadReceipt.parse(body);
        if (documentFormat(receipt.original_filename, receipt.media_type) !== format) {
          throw new Error("Unexpected upload format.");
        }
        request = { draftId, draftRevision, fileId: receipt.id, requestKey: crypto.randomUUID() };
        // Retain the receipt and original revision if queue admission needs to be repeated.
        setAdmission(request);
        setBusy("queuing");
      }
      const result = await startCourseImport(request);
      if (result.status === "error") {
        setError(result);
        return;
      }
      retryRequest.current = null;
      setTracked({ jobId: result.jobId, fileId: request.fileId, snapshot: null });
      setStatusError(null);
      setDownloadError(null);
      setFile(null);
      setAdmission(null);
      form.reset();
    } catch {
      setError({ message: request
        ? "Queue admission could not be confirmed. Select Start import again to check the same request."
        : "The document upload could not be confirmed. Check the file and try again." });
    } finally {
      setBusy(null);
    }
  }

  return (
    <section aria-labelledby={headingId} className="mt-6 grid min-w-0 gap-4 border-t border-border-strong pt-5">
      <h2 id={headingId} className="text-xl font-semibold">Import document</h2>
      <form className={formClasses.form} onSubmit={submit}>
        <Field id={fileId} label="Document file" hint="PDF, DOCX, or PPTX, up to 10 MiB."
          type="file" accept={acceptedDocuments}
          className="min-w-0 file:me-2 file:font-semibold file:text-primary"
          aria-disabled={Boolean(busy)}
          onClick={(event) => { if (busy) event.preventDefault(); }}
          onChange={(event) => {
            if (busy) return;
            setFile(event.currentTarget.files?.[0] ?? null);
            setAdmission(null);
            setError(null);
          }} />
        <div className="grid justify-items-start gap-2">
          <button type="submit" data-variant="primary" aria-disabled={!canStart}
            aria-describedby={hasEdits ? `${fileId}-corrections` : undefined}
            className={`${buttonClass} aria-disabled:opacity-60`}>Start import</button>
          {hasEdits && <p id={`${fileId}-corrections`} className="text-sm text-muted-foreground">
            Save or discard your extraction corrections to start another import.
          </p>}
        </div>
      </form>
      {error && <ImportTrouble trouble={error} />}
      <div ref={statusRegion} tabIndex={-1} role="status" aria-atomic="true">
        {busy === "uploading" ? "Uploading document…" : busy === "queuing" ? "Queueing import…" :
          busy === "cancelling" ? "Cancelling import…" : busy === "retrying" ? "Retrying import…" : (state || requiresRecheck) && (
          <div className="grid gap-1 [overflow-wrap:anywhere]">
            <p className="font-semibold">{requiresRecheck ? "Import status unavailable" : state && statusMessages[state]}</p>
            {requiresRecheck && state && <p>Last seen as {statusMessages[state].toLowerCase()}.</p>}
            {hasEdits && deferredLatest === "new-import" && <p>Save or discard your corrections to show the latest import.</p>}
            {hasEdits && deferredLatest === "review-changed" && (
              <p>The saved extraction changed. Copy text you want to keep, then discard your corrections to load the saved review.</p>
            )}
            {failure && jobId && <>
              <p>{failureMessages[failure]}</p>
              {failure === "invalid_input" && review?.outcome === "failed" && <ImportWarnings warnings={review.warnings} />}
              <CourseFailureReference reference={jobId} />
            </>}
          </div>
        )}
      </div>
      {statusError && <ImportTrouble trouble={statusError.trouble} />}
      {requiresRecheck && <div>
        <button ref={recheckButton} type="button" aria-disabled={isRechecking} data-variant="secondary"
          className={`${buttonClass} aria-disabled:opacity-60`} onClick={() => setIsRechecking(true)}>
          {isRechecking ? "Checking status…" : "Recheck status"}
        </button>
      </div>}
      <div className="flex flex-wrap gap-2 empty:hidden">
        {isActive && !requiresRecheck && (
          <button ref={cancelButton} type="button" aria-disabled={Boolean(busy)} data-variant="secondary"
            className={`${buttonClass} aria-disabled:opacity-60`} onClick={(event) => { void cancelImport(event.currentTarget); }}>
            Cancel import
          </button>
        )}
        {offersRetry && (
          <button type="button" aria-disabled={!canRetry} data-variant="primary"
            className={`${buttonClass} aria-disabled:opacity-60`} onClick={(event) => { void retryImport(event.currentTarget); }}>
            Retry import
          </button>
        )}
        {offersReplacement && (
          <button type="button" aria-disabled={Boolean(busy)} data-variant="secondary"
            className={`${buttonClass} aria-disabled:opacity-60`} onClick={() => {
              if (busy) return;
              const picker = document.getElementById(fileId);
              if (picker instanceof HTMLInputElement) {
                picker.focus();
                picker.click();
              }
            }}>
            Choose another file
          </button>
        )}
        {originalId && !isActive && (
          <button type="button" aria-disabled={isDownloading || Boolean(busy)} data-variant="secondary"
            className={`${buttonClass} aria-disabled:opacity-60`} onClick={() => { void downloadOriginal(); }}>
            {isDownloading ? "Downloading original…" : "Download original"}
          </button>
        )}
      </div>
      {downloadError && <ImportTrouble trouble={downloadError} />}
      {review && (review.outcome === "succeeded" || failure === "unreadable") && (
        <ImportReview key={review.id} review={review} draftRevision={draftRevision} edits={edits} setEdits={setEdits}
          regionRef={reviewRegion} pending={reviewPending} setPending={setReviewPending}
          isImporting={Boolean(busy)}
          canWrite={!requiresRecheck && !needsSourceRefresh && deferredLatest !== "review-changed"}
          sourceToUpdate={sourceToUpdate}
          onUseSource={!deferredLatest && !needsSourceRefresh && !isSavingDraft ? onUseSource : undefined}
          onStale={() => { needsLatest.current = true; }}
          onSaved={(updated) => setTracked((current) => current?.snapshot?.review?.id === updated.id
            ? { ...current, snapshot: { ...current.snapshot, review: updated } } : current)} />
      )}
    </section>
  );
}

function ImportReview({ review, draftRevision, edits, setEdits, regionRef, pending, setPending, isImporting, canWrite,
  sourceToUpdate, onUseSource, onStale, onSaved }: {
  review: ExtractionReview;
  draftRevision: number;
  edits: Corrections;
  setEdits: Dispatch<SetStateAction<Corrections>>;
  regionRef: Ref<HTMLElement>;
  pending: ReviewIntent | null;
  setPending: (intent: ReviewIntent | null) => void;
  isImporting: boolean;
  canWrite: boolean;
  sourceToUpdate?: SourceReference;
  onUseSource?: UseSource;
  onStale: () => void;
  onSaved: (review: ExtractionReview) => void;
}) {
  const headingId = useId();
  const [error, setError] = useState<Trouble | null>(null);
  const [notice, setNotice] = useState("");
  const hasEdits = Object.keys(edits).length > 0;
  const hasUsableText = review.segments.some((segment) => segment.method !== "unreadable" &&
    (review.corrected_text[segment.id] ?? segment.text).trim() !== "");
  const isConfirmed = review.confirmed_revision === review.review_revision;
  const isFailed = review.outcome === "failed";
  const isReadOnly = isFailed || Boolean(pending) || isImporting;
  const canDiscard = hasEdits && !isReadOnly;
  const canSave = canWrite && canDiscard;
  const canConfirm = canWrite && hasUsableText && !hasEdits && !isConfirmed && !isReadOnly;
  const locationCounts = new Map<string, number>();
  for (const segment of review.segments) {
    const location = sourceLocation(segment);
    locationCounts.set(location, (locationCounts.get(location) ?? 0) + 1);
  }

  async function reviewImport(intent: ReviewIntent) {
    if (intent === "save" ? !canSave : !canConfirm) return;
    setError(null);
    setNotice("");
    setPending(intent);
    const request = { runId: review.id, draftRevision, reviewRevision: review.review_revision };
    try {
      const result = intent === "save"
        ? await saveCourseImportCorrections({ ...request, corrections: { ...review.corrected_text, ...edits } })
        : await confirmCourseImport(request);
      if (result.status === "error") {
        if (result.code === "STALE_REVISION") onStale();
        setError(result.code === "STALE_REVISION" && hasEdits
          ? { ...result, message: `Copy your unsaved corrections first. ${result.message}` }
          : result);
        return;
      }
      onSaved(result.review);
      setEdits({});
      if (intent === "save") setNotice("Corrections saved.");
    } catch {
      setError({ message: "This change could not be confirmed. Check the saved extraction before trying again." });
    } finally {
      setPending(null);
    }
  }

  return (
    <section ref={regionRef} aria-labelledby={headingId} className={formClasses.form}>
      <h3 id={headingId} className="text-base font-semibold">Extraction review</h3>
      <ImportWarnings warnings={review.warnings} />
      {review.segments.length > 0 && <ol role="list" className="grid min-w-0 gap-4" aria-label="Extracted source text">
        {review.segments.map((segment) => {
          const id = `extraction-segment-${segment.id}`;
          const location = sourceLocation(segment);
          const method = SOURCE_METHOD_LABELS[segment.method];
          const hasRepeatedLocation = (locationCounts.get(location) ?? 0) > 1;
          const label = hasRepeatedLocation ? `${location} · ${method} (section ${segment.position})` : location;
          const savedText = review.corrected_text[segment.id] ?? segment.text;
          const selectSource = canWrite && isConfirmed && !hasEdits && !isReadOnly && savedText.trim()
            && segment.method !== "unreadable" ? onUseSource : undefined;
          const hasUpdatedSource = segment.id === sourceToUpdate?.segment_id
            && review.review_revision !== sourceToUpdate.review_revision;
          const sourceAction = hasUpdatedSource ? "Update lesson source" : "Use in lesson";
          return (
            <li key={segment.id} className={formClasses.field}>
              {isFailed ? (
                <>
                  <p className="font-semibold">{hasRepeatedLocation ? label : `${label} · ${method}`}</p>
                  {savedText && <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{savedText}</p>}
                </>
              ) : segment.method === "unreadable" ? <p className="font-semibold">{label} has no readable text.</p> : (
                <>
                  <label htmlFor={id}>{label}</label>
                  {!hasRepeatedLocation && <p id={`${id}-method`} className="text-sm text-muted-foreground">{method}</p>}
                  <textarea id={id} value={edits[segment.id] ?? savedText} rows={5} readOnly={isReadOnly}
                    aria-describedby={[
                      !hasRepeatedLocation && `${id}-method`,
                      segment.warnings.length > 0 && `${id}-warnings`,
                    ].filter(Boolean).join(" ") || undefined}
                    className="min-w-0 resize-y [overflow-wrap:anywhere]"
                    onChange={(event) => {
                      const text = event.currentTarget.value;
                      setEdits((previous) => {
                        const next = { ...previous };
                        if (text === savedText) delete next[segment.id];
                        else next[segment.id] = text;
                        return next;
                      });
                    }} />
                </>
              )}
              <ImportWarnings id={`${id}-warnings`} warnings={segment.warnings} />
              {selectSource && <div>
                <button type="button" className={buttonClass} data-variant="secondary" aria-label={`${sourceAction}: ${label}`}
                  onClick={() => selectSource(savedText, segment.id, review.review_revision)}>{sourceAction}</button>
              </div>}
            </li>
          );
        })}
      </ol>}
      {!isFailed && <>
        <div className="flex flex-wrap gap-2">
          <button type="button" data-variant="secondary" aria-disabled={!canSave}
            className={`${buttonClass} aria-disabled:opacity-60`} onClick={() => { void reviewImport("save"); }}>Save corrections</button>
          <button type="button" data-variant="secondary" aria-disabled={!canDiscard}
            className={`${buttonClass} aria-disabled:opacity-60`} onClick={() => {
              if (!canDiscard) return;
              setEdits({});
              setError(null);
              setNotice(isConfirmed ? "" : "Unsaved corrections discarded.");
            }}>Discard corrections</button>
          <button type="button" data-variant="primary" aria-disabled={!canConfirm}
            className={`${buttonClass} aria-disabled:opacity-60`} onClick={() => { void reviewImport("confirm"); }}>Confirm extraction</button>
        </div>
        <p className="text-sm text-muted-foreground" role="status" aria-atomic="true">
          {pending === "save" ? "Saving corrections…" : pending === "confirm" ? "Confirming extraction…" :
            hasEdits ? "Unsaved corrections." : notice ||
            (isConfirmed ? `Confirmed revision ${review.confirmed_revision}.` : "Save any corrections before confirming.")}
        </p>
        {error && <ImportTrouble trouble={error} />}
      </>}
    </section>
  );
}
