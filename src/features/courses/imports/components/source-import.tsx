"use client";

import { useEffect, useEffectEvent, useId, useRef, useState, type FormEvent } from "react";
import type { z } from "zod";
import { useActionToast, useToast } from "@/src/components/ui/toast";
import { buttonClass } from "@/src/components/ui/button";
import { PendingSpinner } from "@/src/components/ui/pending-spinner";
import { PendingStatus, useDelayedPending } from "@/src/components/ui/pending-status";
import { Field, formClasses } from "@/src/components/ui/field";
import { CourseFailureReference } from "@/src/features/courses/shared/components/course-action-form";
import type {
  CourseImport, ExtractionJobStatus, ImportError, SourceAddition, retryImportInput, startImportInput,
} from "@/src/infrastructure/processing/import-contract";
import { cancelCourseImport } from "../actions/cancel-course-import";
import { retryCourseImport } from "../actions/retry-course-import";
import { startCourseImport } from "../actions/start-course-import";
import { downloadImportOriginal, IMPORT_DOWNLOAD_ERROR } from "../api/download-import-original";
import { getImportStatus, type ImportStatusError } from "../api/get-import-status";
import type { ImportRequestError } from "../api/read-import-request-error";
import {
  getImportDocumentFormat, IMPORT_DOCUMENT_ACCEPT, IMPORT_UPLOAD_ERROR, uploadImportDocument,
} from "../api/upload-import-document";
import { ImportRecovery, ImportWarnings } from "./import-feedback";
import {
  ImportReview, type GenerationConfirmation, type ImportCorrections, type ImportReviewIntent,
  type ImportSourceReference, type UseImportSource,
} from "./import-review";

type Admission = z.infer<typeof startImportInput>;
type StatusTrouble = ImportStatusError & { needsSignIn?: boolean };
type ActionTrouble = ImportRequestError & { guidance?: string };
type DeferredLatest = "new-import" | "review-changed";
type TrackedImport = {
  jobId: string;
  fileId: string;
  snapshot: CourseImport | null;
};

const failureMessages = {
  invalid_input: "The document could not be processed. Choose another readable document.",
  unreadable: "No readable text was found. Choose another document or enter the lesson text manually.",
  temporary_failure: "Processing is temporarily unavailable. You can retry with the saved original.",
  stale_draft: "The saved draft changed during processing. Retry to use the current saved draft.",
  access_lost: "Processing stopped because access to this draft changed.",
  timed_out: "Processing timed out. You can retry with the saved original.",
} satisfies Record<Exclude<ExtractionJobStatus["failure_code"], "cancelled" | null>, string>;

const statusMessages = {
  queued: "Waiting for an extraction worker",
  running: "Extracting document text for review",
  succeeded: "Ready to review",
  failed: "Failed",
} satisfies Record<ExtractionJobStatus["state"], string>;

function isTerminal(snapshot: CourseImport | null): boolean {
  return snapshot?.job.state === "succeeded" || snapshot?.job.state === "failed";
}

function trackImport(snapshot: CourseImport | null): TrackedImport | null {
  if (!snapshot || snapshot.job.failure_code === "cancelled") return null;
  return { jobId: snapshot.job.id, fileId: snapshot.job.source_file_id, snapshot };
}

function moveFocusIfNeeded(from: HTMLElement | null, to: HTMLElement | null) {
  if (from && document.activeElement === from) to?.focus();
}

export function SourceImport({ draftId, draftRevision, initialImport, isVisible,
  sourceConflictId, sourceToUpdate, onUseSource, isSavingDraft, beginAdmission, endAdmission, generation,
  needsDraftRefresh, isRefreshingDraft, onRefreshDraft }: {
  draftId: string;
  draftRevision: number;
  initialImport: CourseImport | ImportError | null;
  isVisible: boolean;
  sourceConflictId?: string;
  sourceToUpdate?: ImportSourceReference;
  onUseSource: UseImportSource;
  isSavingDraft: boolean;
  beginAdmission: () => boolean;
  endAdmission: () => void;
  generation?: GenerationConfirmation;
  needsDraftRefresh: boolean;
  isRefreshingDraft: boolean;
  onRefreshDraft: () => void;
}) {
  const headingId = useId();
  const fileId = useId();
  const showToast = useToast();
  const pollingOutage = useRef(false);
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
  const starting = busy === "uploading" || busy === "queuing";
  const showStartProgress = useDelayedPending(starting);
  const [reviewPending, setReviewPending] = useState<ImportReviewIntent | null>(null);
  const [reviewNeedsReload, setReviewNeedsReload] = useState(false);
  const [error, setError] = useState<ActionTrouble | null>(null);
  const [isRechecking, setIsRechecking] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<ImportRequestError | null>(null);
  const [edits, setEdits] = useState<ImportCorrections>({});
  const [additions, setAdditions] = useState<SourceAddition[] | null>(null);
  const [refreshedSourceConflict, setRefreshedSourceConflict] = useState<string>();
  useActionToast(error, error?.fileError ? undefined : error?.message, "error");
  useActionToast(downloadError, downloadError?.message, "error");
  const { jobId, snapshot, fileId: originalId } = tracked ?? {};
  const state = snapshot?.job.state ?? (tracked ? "queued" : null);
  const isActive = state === "queued" || state === "running";
  const requiresRecheck = statusError?.requiresRecheck ?? false;
  const hasEdits = Object.keys(edits).length > 0 || additions !== null;
  const isMutating = Boolean(busy || reviewPending || generation?.isUnconfirmed);
  const needsSourceRefresh = Boolean(sourceConflictId && refreshedSourceConflict !== sourceConflictId);
  const draftRefreshPending = needsDraftRefresh || isRefreshingDraft;
  const canStart = Boolean(file) && !isSavingDraft && !draftRefreshPending && !isMutating && !isActive && !requiresRecheck &&
    !hasEdits && !deferredLatest && !isDownloading;
  const failure = snapshot?.job.failure_code;
  const review = snapshot?.review;
  const offersRetry = failure === "temporary_failure" || failure === "timed_out" || failure === "stale_draft";
  const offersReplacement = failure === "invalid_input" || failure === "unreadable";
  const canRetry = offersRetry && !isSavingDraft && !draftRefreshPending && !isMutating && !requiresRecheck &&
    !hasEdits && !deferredLatest && !isDownloading;
  const deferLatest = useEffectEvent((latest: CourseImport | null): DeferredLatest | null => {
    if (!hasEdits) return null;
    if (latest?.job.id !== jobId) return "new-import";
    if (latest?.review?.review_revision !== review?.review_revision ||
        latest?.review?.confirmed_revision !== review?.confirmed_revision) return "review-changed";
    return null;
  });
  const canReceiveStatus = useEffectEvent(() => isVisible && !isMutating && !draftRefreshPending);

  useEffect(() => {
    if (!isVisible) {
      // Reentry checks the draft once before resuming polling a specific job.
      needsLatest.current = true;
      return;
    }
    if (isMutating || draftRefreshPending || (requiresRecheck && !isRechecking)) return;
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
        const result = await getImportStatus(
          draftId, checkingLatest ? undefined : currentJob, AbortSignal.any([request.signal, AbortSignal.timeout(10_000)]),
        );
        if (request.signal.aborted || !isAvailable() || !canReceiveStatus()) return;
        if (result.status === "unavailable") {
          const manual = checkingManually;
          done = checkingLatest || manual || result.requiresRecheck;
          if (done) moveFocusIfNeeded(cancelButton.current, statusRegion.current);
          if (!pollingOutage.current || manual) showToast(result.trouble.message, "error");
          pollingOutage.current = true;
          const requiresRecheck = done;
          setStatusError((previous) => !manual && previous?.requiresRecheck === requiresRecheck && previous.needsSignIn === result.requiresRecheck
            ? previous
            : { trouble: result.trouble, requiresRecheck, needsSignIn: result.requiresRecheck });
        } else {
          pollingOutage.current = false;
          const { latest } = result;
          const next = trackImport(latest);
          const pendingLatest = checkingLatest ? deferLatest(next?.snapshot ?? null) : null;
          if (checkingLatest) {
            needsLatest.current = false;
            setReviewNeedsReload(false);
            setDeferredLatest(pendingLatest);
            if (sourceConflictId) setRefreshedSourceConflict(sourceConflictId);
          }
          if (!pendingLatest) {
            const previousJob = currentJob;
            if (checkingLatest) {
              setTracked(next);
              if (next?.jobId !== previousJob) {
                if (reviewRegion.current?.contains(document.activeElement)) statusRegion.current?.focus();
                setError(null);
                setDownloadError(null);
              }
            } else if (latest) {
              setTracked((current) => current && current.jobId === previousJob && !isTerminal(current.snapshot)
                ? next : current);
              if (!next) setError(null);
            }
            currentJob = next?.jobId;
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
  }, [deferredLatest, draftId, draftRefreshPending, hasEdits, isActive, isMutating, isRechecking, isVisible,
    jobId, needsSourceRefresh, requiresRecheck, showToast, sourceConflictId]);

  async function cancelImport(button: HTMLButtonElement) {
    if (!jobId || !isActive || requiresRecheck || busy) return;
    const message = "Cancellation could not be confirmed.";
    const guidance = "Check the import status before trying cancellation again.";
    setBusy("cancelling");
    setError(null);
    try {
      const result = await cancelCourseImport({ jobId });
      if (result.status === "error") {
        setError(result.code === "UNAVAILABLE" ? { ...result, message, guidance } : result);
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
      if (latest.job.failure_code === "cancelled") showToast("Import cancelled.", "success");
      else showToast("The import already finished.", "neutral");
    } catch {
      setError({ message, guidance });
    } finally {
      setBusy(null);
    }
  }

  async function retryImport(button: HTMLButtonElement) {
    if (!jobId || !originalId || !canRetry || !beginAdmission()) return;
    const message = "The retry could not be confirmed. Select Retry import again to check the same request.";
    const guidance = "Retrying will recheck the same request.";
    setBusy("retrying");
    setError(null);
    try {
      // A lost response can still have committed admission for this exact request.
      const request = retryRequest.current?.jobId === jobId ? retryRequest.current
        : { jobId, draftId, draftRevision, fileId: originalId, requestKey: crypto.randomUUID() };
      retryRequest.current = request;
      const result = await retryCourseImport(request);
      if (result.status === "error") {
        if (result.code !== "UNAVAILABLE") retryRequest.current = null;
        setError(result.code === "UNAVAILABLE" ? { ...result, message, guidance } : result);
        return;
      }
      retryRequest.current = null;
      moveFocusIfNeeded(button, statusRegion.current);
      setTracked({ jobId: result.jobId, fileId: originalId, snapshot: null });
      setStatusError(null);
      setDownloadError(null);
      showToast("Import retry queued.", "success");
    } catch {
      setError({ message, guidance });
    } finally {
      setBusy(null);
      endAdmission();
    }
  }

  async function downloadOriginal() {
    if (!originalId || busy || isDownloading) return;
    setIsDownloading(true);
    setDownloadError(null);
    try {
      const result = await downloadImportOriginal(originalId);
      if (result.status === "unavailable") {
        setDownloadError(result.trouble);
        return;
      }
      const { filename, blob } = result;
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = filename;
      link.click();
      showToast("Original download started.", "neutral");
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1_000);
    } catch {
      setDownloadError({ message: IMPORT_DOWNLOAD_ERROR });
    } finally {
      setIsDownloading(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || !canStart) return;
    const form = event.currentTarget;
    setError(null);
    const format = getImportDocumentFormat(file);
    if (!format) {
      setError({ message: "Invalid document.", fileError: "Choose a nonempty PDF, DOCX, or PPTX file up to 10 MiB." });
      return;
    }
    if (!beginAdmission()) return;

    let request = admission;
    setBusy(request ? "queuing" : "uploading");
    try {
      if (!request) {
        const upload = await uploadImportDocument(draftId, file, format);
        if (upload.status === "unavailable") {
          setError(upload.trouble);
          return;
        }
        request = { draftId, draftRevision, fileId: upload.fileId, requestKey: crypto.randomUUID() };
        // Retain the receipt and original revision if queue admission needs to be repeated.
        setAdmission(request);
        setBusy("queuing");
      }
      const result = await startCourseImport(request);
      if (result.status === "error") {
        setError(result.code === "UNAVAILABLE" ? {
          ...result,
          guidance: "Select Start import again to check the same request using the saved upload.",
        } : result);
        return;
      }
      retryRequest.current = null;
      setTracked({ jobId: result.jobId, fileId: request.fileId, snapshot: null });
      setStatusError(null);
      setDownloadError(null);
      setFile(null);
      setAdmission(null);
      form.reset();
      showToast("Import queued.", "success");
    } catch {
      setError(request ? {
        message: "Queue admission could not be confirmed. Select Start import again to check the same request.",
        guidance: "Starting this import again will recheck the saved upload.",
      } : { message: IMPORT_UPLOAD_ERROR });
    } finally {
      setBusy(null);
      endAdmission();
    }
  }

  return (
    <section aria-labelledby={headingId} className="mt-6 grid min-w-0 gap-4 border-t border-border-strong pt-5">
      <h2 id={headingId} className="text-xl font-semibold">Import document</h2>
      <form className={formClasses.form} onSubmit={submit}>
        <Field id={fileId} label="Document file" error={error?.fileError} announceError hint="PDF, DOCX, or PPTX, up to 10 MiB."
          type="file" accept={IMPORT_DOCUMENT_ACCEPT}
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
            className={`${buttonClass} aria-disabled:opacity-60`}>
            <PendingSpinner pending={starting} />
            Start import
          </button>
          {hasEdits && <p id={`${fileId}-corrections`} className="text-sm text-muted-foreground">
            Save or discard your extraction corrections to start another import.
          </p>}
        </div>
      </form>
      {error && <ImportRecovery trouble={error} guidance={error.guidance} />}
      <div ref={statusRegion} tabIndex={-1} role="status" aria-atomic="true">
        {starting ? showStartProgress && (busy === "uploading"
          ? "Sending the document to the server"
          : "Document saved. Adding it to the extraction queue.") : (state || requiresRecheck) && (
          <div className="grid gap-1 [overflow-wrap:anywhere]">
            <p className="font-semibold">{requiresRecheck ? "Import status unavailable" : state && statusMessages[state]}</p>
            {requiresRecheck && state && <p>Last seen as {statusMessages[state].toLowerCase()}.</p>}
            {hasEdits && deferredLatest === "new-import" && <p>Save or discard your corrections to show the latest import.</p>}
            {hasEdits && deferredLatest === "review-changed" && (
              <p>The saved extraction changed. Copy text you want to keep, then discard your corrections to load the saved review.</p>
            )}
            {failure && failure !== "cancelled" && jobId && <>
              <p>{failureMessages[failure]}</p>
              {failure === "invalid_input" && review?.outcome === "failed" && <ImportWarnings warnings={review.warnings} />}
              <CourseFailureReference reference={jobId} />
            </>}
          </div>
        )}
      </div>
      {statusError && <ImportRecovery trouble={statusError.trouble} guidance={statusError.needsSignIn
        ? "Sign in again with the professor account that started this import, then recheck its status."
        : requiresRecheck ? "Recheck the import to retrieve its current state." : "Last known status shown while reconnecting."} />}
      {needsDraftRefresh && !isRefreshingDraft && <div>
        <button type="button" data-variant="secondary" className={buttonClass} onClick={onRefreshDraft}>
          Recheck saved draft
        </button>
      </div>}
      <PendingStatus message={isRefreshingDraft ? "Checking the saved draft" : undefined} />
      {requiresRecheck && <div>
        <button ref={recheckButton} type="button" aria-disabled={isRechecking} data-variant="secondary"
          className={`${buttonClass} aria-disabled:opacity-60`} onClick={() => setIsRechecking(true)}>
          <PendingSpinner pending={isRechecking} />
          Recheck status
        </button>
        <PendingStatus message={isRechecking ? "Checking import status" : undefined} />
      </div>}
      <div className="flex flex-wrap gap-2 empty:hidden">
        {isActive && !requiresRecheck && (
          <button ref={cancelButton} type="button" aria-disabled={Boolean(busy)} data-variant="secondary"
            className={`${buttonClass} aria-disabled:opacity-60`} onClick={(event) => { void cancelImport(event.currentTarget); }}>
            <PendingSpinner pending={busy === "cancelling"} />
            Cancel import
          </button>
        )}
        {offersRetry && (
          <button type="button" aria-disabled={!canRetry} data-variant="primary"
            className={`${buttonClass} aria-disabled:opacity-60`} onClick={(event) => { void retryImport(event.currentTarget); }}>
            <PendingSpinner pending={busy === "retrying"} />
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
            <PendingSpinner pending={isDownloading} />
            Download original
          </button>
        )}
      </div>
      <PendingStatus message={busy === "cancelling" ? "Cancelling import" : busy === "retrying" ? "Retrying import" :
        isDownloading ? "Downloading original" : undefined} />
      {downloadError && <ImportRecovery trouble={downloadError} />}
      {review && (review.outcome === "succeeded" || failure === "unreadable") && (
        <ImportReview key={review.id} review={review} draftRevision={draftRevision} edits={edits} setEdits={setEdits}
          additions={additions} setAdditions={setAdditions} isVisible={isVisible}
          generation={generation && deferredLatest ? {
            ...generation, blockedReason: "Review the latest saved extraction before generating a draft.",
          } : generation}
          regionRef={reviewRegion} pending={reviewPending} setPending={setReviewPending}
          isImporting={Boolean(busy)}
          canWrite={!isSavingDraft && !draftRefreshPending && !requiresRecheck && !needsSourceRefresh && !reviewNeedsReload
            && deferredLatest !== "review-changed"}
          sourceToUpdate={sourceToUpdate}
          onUseSource={!deferredLatest && !needsSourceRefresh && !isSavingDraft ? onUseSource : undefined}
          onStale={() => {
            needsLatest.current = true;
            setReviewNeedsReload(true);
            onRefreshDraft();
          }}
          onSaved={(updated) => setTracked((current) => current?.snapshot?.review?.id === updated.id
            ? { ...current, snapshot: { ...current.snapshot, review: updated } } : current)} />
      )}
    </section>
  );
}
