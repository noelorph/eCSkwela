import { useId, useRef, useState, type Dispatch, type Ref, type SetStateAction } from "react";
import { Dialog, DialogActions } from "@/src/components/ui/dialog";
import { useActionToast, useToast } from "@/src/components/ui/toast";
import { buttonClass } from "@/src/components/ui/button";
import { PendingSpinner } from "@/src/components/ui/pending-spinner";
import { PendingStatus } from "@/src/components/ui/pending-status";
import { formClasses } from "@/src/components/ui/field";
import type { DraftLessonInput } from "@/src/features/courses/authoring/schemas/course-draft.schema";
import { DOCUMENT_MEDIA_TYPES } from "@/src/infrastructure/files/document-format";
import { sourcePassages } from "@/src/infrastructure/processing/import-contract";
import type { ExtractionReview, SourceAddition } from "@/src/infrastructure/processing/import-contract";
import { confirmCourseImport } from "../actions/confirm-course-import";
import { saveCourseImportCorrections } from "../actions/save-course-import-corrections";
import type { ImportRequestError } from "../api/read-import-request-error";
import { ImportRecovery, ImportWarnings } from "./import-feedback";
import { SOURCE_METHOD_LABELS, sourceLocation } from "./lesson-source-details";
import { OriginalPdfPage } from "./original-pdf-page";
import type { z } from "zod";
import type { correctImportInput } from "@/src/infrastructure/processing/import-contract";
import type { SavedImportReview } from "../mutations/course-import-mutations.server";
import { questionTypeLabels } from "../../authoring/generation/contract";
import type { QuestionType } from "../../authoring/generation/contract";

export type ImportCorrections = Record<string, string>;
export type ImportReviewIntent = "save" | "confirm" | "generate";
export type GenerationConfirmation = {
  confirm: (input: z.infer<typeof correctImportInput>) => Promise<SavedImportReview>;
  blockedReason?: string;
  types?: readonly QuestionType[];
  onChooseTypes?: () => void;
  retry?: boolean;
  isUnconfirmed?: boolean;
};
export type UseImportSource = (text: string, segmentId: string, reviewRevision: number) => void;
export type ImportSourceReference = NonNullable<DraftLessonInput["source_ref"]>;

export function ImportReview({ review, draftRevision, edits, setEdits, regionRef, pending, setPending, isImporting, canWrite,
  additions, setAdditions, generation, isVisible = true, sourceToUpdate, onUseSource, onStale, onSaved }: {
  review: ExtractionReview;
  draftRevision: number;
  edits: ImportCorrections;
  setEdits: Dispatch<SetStateAction<ImportCorrections>>;
  additions: SourceAddition[] | null;
  setAdditions: (additions: SourceAddition[] | null) => void;
  generation?: GenerationConfirmation;
  isVisible?: boolean;
  regionRef: Ref<HTMLElement>;
  pending: ImportReviewIntent | null;
  setPending: (intent: ImportReviewIntent | null) => void;
  isImporting: boolean;
  canWrite: boolean;
  sourceToUpdate?: ImportSourceReference;
  onUseSource?: UseImportSource;
  onStale: () => void;
  onSaved: (review: ExtractionReview) => void;
}) {
  const headingId = useId();
  const generationDialog = useRef<HTMLDialogElement>(null);
  const generateButton = useRef<HTMLButtonElement>(null);
  const pageButton = useRef<HTMLButtonElement>(null);
  const submitting = useRef(false);
  const [pdfPage, setPdfPage] = useState<number>();
  const [error, setError] = useState<(ImportRequestError & { guidance?: string }) | null>(null);
  const showToast = useToast();
  useActionToast(error, error?.message, "error");
  const sourceAdditions = additions ?? review.additions;
  const hasEdits = Object.keys(edits).length > 0 || additions !== null;
  const additionsComplete = sourceAdditions.every(({ text, figure_label }) =>
    text.trim() && (figure_label === undefined || figure_label.trim()));
  const corrected = { ...review.corrected_text, ...edits };
  const passages = sourcePassages({ segments: review.segments, corrected_text: corrected, additions: sourceAdditions });
  const includedLocations = new Set(passages.filter(({ text }) => text.trim()).map(({ segment_id }) => segment_id));
  const extractedLocations = new Set(passages.filter(({ method }) => method !== "professor").map(({ segment_id }) => segment_id));
  const hasUsableText = review.segments.some((segment) => segment.method !== "unreadable" &&
    (review.corrected_text[segment.id] ?? segment.text).trim() !== "") || review.additions.length > 0;
  const isConfirmed = review.confirmed_revision === review.review_revision;
  const isFailed = review.outcome === "failed";
  const checkingGeneration = Boolean(generation?.isUnconfirmed);
  const isReadOnly = isFailed || Boolean(pending) || isImporting || checkingGeneration;
  const canDiscard = hasEdits && !isReadOnly;
  const canSave = canWrite && canDiscard && additionsComplete;
  const canConfirm = canWrite && hasUsableText && !hasEdits && !isConfirmed && !isReadOnly;
  const canGenerate = checkingGeneration ? !pending && !isImporting
    : Boolean(generation && !generation.blockedReason && canWrite && !isReadOnly
      && generation.types?.length !== 0 && includedLocations.size && additionsComplete);
  const unresolved = [...new Set(review.segments.filter(({ id }) => !includedLocations.has(id)).map(sourceLocation))];
  const includedWithWarnings = [...new Set(review.segments.filter(({ id, warnings }) =>
    extractedLocations.has(id) && warnings.length > 0).map(sourceLocation))];
  const locationCounts = new Map<string, number>();
  for (const segment of review.segments) {
    const location = sourceLocation(segment);
    locationCounts.set(location, (locationCounts.get(location) ?? 0) + 1);
  }

  async function reviewImport(intent: ImportReviewIntent) {
    if (submitting.current || (intent === "save" ? !canSave : intent === "confirm" ? !canConfirm : !canGenerate)) return;
    submitting.current = true;
    setError(null);
    setPending(intent);
    const request = { runId: review.id, draftRevision, reviewRevision: review.review_revision };
    const changes = { ...request, corrections: corrected, additions: sourceAdditions };
    try {
      const result = intent === "save"
        ? await saveCourseImportCorrections(changes)
        : intent === "generate" ? await generation?.confirm(changes) : await confirmCourseImport(request);
      if (!result) return;
      if (result.status === "error") {
        if (intent === "generate" && generation?.types && result.code === "UNAVAILABLE") {
          setError({ ...result, guidance: "Check the generation request to recover its saved result." });
          return;
        }
        const needsRefresh = result.code === "STALE_REVISION" || result.code === "UNAVAILABLE";
        if (needsRefresh) {
          if (intent === "generate") generationDialog.current?.close();
          onStale();
        }
        setError(needsRefresh ? {
          ...result,
          message: result.code === "STALE_REVISION"
            ? (intent === "generate" && generation?.types ? result.message : "The saved draft or extraction changed.")
            : "This change could not be confirmed.",
          guidance: "Review the saved draft and extraction before submitting the change again.",
        } : result);
        return;
      }
      onSaved(result.review);
      setEdits({});
      setAdditions(null);
      if (intent === "generate") generationDialog.current?.close();
      showToast(intent === "save" ? "Corrections saved."
        : intent === "generate" && generation?.types ? "Mock generation request recorded." : "Extraction confirmed.", "success");
    } catch {
      if (intent === "generate") generationDialog.current?.close();
      onStale();
      setError({
        message: "This change could not be confirmed.",
        guidance: "Review the saved draft and extraction before submitting the change again.",
      });
    } finally {
      submitting.current = false;
      setPending(null);
    }
  }

  return (
    <section ref={regionRef} aria-labelledby={headingId} className={formClasses.form}>
      <h3 id={headingId} className="text-base font-semibold">Extraction review</h3>
      <p className="break-words text-sm">{review.original_filename}</p>
      <ImportWarnings warnings={review.warnings} />
      {review.segments.length > 0 && <ol role="list" className="grid min-w-0 gap-4" aria-label="Extracted source text">
        {review.segments.map((segment, index) => {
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
          const firstInLocation = index === 0 || sourceLocation(review.segments[index - 1]) !== location;
          const segmentAdditions = sourceAdditions.filter((addition) => addition.segment_id === segment.id);
          return (
            <li key={segment.id} className={formClasses.field}>
              {firstInLocation && <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-semibold">{location}</h4>
                {review.media_type === DOCUMENT_MEDIA_TYPES.pdf && segment.page_number !== null && (
                  <button type="button" className={buttonClass} data-variant="secondary" onClick={(event) => {
                    pageButton.current = event.currentTarget;
                    setPdfPage(segment.page_number ?? undefined);
                  }}>Open page {segment.page_number}</button>
                )}
              </div>}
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
              {segmentAdditions.map((addition, additionIndex) => (
                <fieldset key={addition.id} className="grid min-w-0 gap-2 rounded border border-border-strong p-3"
                  disabled={isReadOnly}>
                  <legend className="text-sm font-semibold">Professor-supplied passage {additionIndex + 1}</legend>
                  <label htmlFor={`${addition.id}-figure`}>Figure label (optional)</label>
                  <input id={`${addition.id}-figure`} value={addition.figure_label ?? ""}
                    onChange={(event) => {
                      const figure_label = event.currentTarget.value || undefined;
                      setAdditions(sourceAdditions.map((item) => item.id === addition.id ? { ...item, figure_label } : item));
                    }} />
                  <label htmlFor={`${addition.id}-text`}>Professor-supplied text</label>
                  <textarea id={`${addition.id}-text`} value={addition.text} rows={3}
                    onChange={(event) => {
                      const text = event.currentTarget.value;
                      setAdditions(sourceAdditions.map((item) => item.id === addition.id ? { ...item, text } : item));
                    }} />
                  <div><button type="button" className={buttonClass} data-variant="secondary"
                    onClick={() => setAdditions(sourceAdditions.filter((item) => item.id !== addition.id))}>
                    Remove passage
                  </button></div>
                </fieldset>
              ))}
              {segmentAdditions.some(({ text }) => text.trim()) && (segment.method === "unreadable" || segment.warnings.length > 0)
                && <p className="text-sm">Supplemented by the professor.</p>}
              {!isFailed && <div>
                <button type="button" className={buttonClass} data-variant="secondary" disabled={isReadOnly}
                  aria-label={`Add professor-supplied text: ${label}`} onClick={() => {
                    const addition = { id: crypto.randomUUID(), segment_id: segment.id, text: "" };
                    setAdditions([...sourceAdditions, addition]);
                    requestAnimationFrame(() => document.getElementById(`${addition.id}-text`)?.focus());
                  }}>Add professor-supplied text</button>
              </div>}
              {selectSource && <div>
                <button type="button" className={buttonClass} data-variant="secondary" aria-label={`${sourceAction}: ${label}`}
                  onClick={() => selectSource(savedText, segment.id, review.review_revision)}>{sourceAction}</button>
              </div>}
            </li>
          );
        })}
      </ol>}
      {isVisible && pdfPage !== undefined && (
        <OriginalPdfPage fileId={review.source_file_id} pageNumber={pdfPage} onClose={() => {
          setPdfPage(undefined);
          pageButton.current?.focus();
        }} />
      )}
      {!isFailed && <>
        <div className="flex flex-wrap gap-2">
          <button type="button" data-variant="secondary" aria-disabled={!canSave}
            className={`${buttonClass} aria-disabled:opacity-60`} onClick={() => { void reviewImport("save"); }}>
            <PendingSpinner pending={pending === "save"} />
            Save corrections
          </button>
          <button type="button" data-variant="secondary" aria-disabled={!canDiscard}
            className={`${buttonClass} aria-disabled:opacity-60`} onClick={() => {
              if (!canDiscard) return;
              setEdits({});
              setAdditions(null);
              setError(null);
              showToast("Unsaved corrections discarded.", "neutral");
            }}>Discard corrections</button>
          <button type="button" data-variant="primary" aria-disabled={!canConfirm}
            className={`${buttonClass} aria-disabled:opacity-60`} onClick={() => { void reviewImport("confirm"); }}>
            <PendingSpinner pending={pending === "confirm"} />
            Confirm extraction
          </button>
          {generation && <button type="button" ref={generateButton} className={buttonClass} data-variant="primary"
            aria-disabled={!canGenerate && !(generation.types?.length === 0 && !generation.blockedReason)} onClick={() => {
              if (!canGenerate) {
                if (!generation.blockedReason && generation.types?.length === 0) generation.onChooseTypes?.();
                return;
              }
              setError(null);
              generationDialog.current?.showModal();
            }}>{checkingGeneration ? "Check generation request" : generation.retry ? "Retry draft generation" : "Generate draft"}</button>}
        </div>
        {!additionsComplete && <p>Enter text for each professor-supplied passage or remove it.</p>}
        {generation?.blockedReason && !checkingGeneration && <p>{generation.blockedReason}</p>}
        <p className="text-sm text-muted-foreground" role="status" aria-atomic="true">
          {hasEdits ? "Unsaved corrections." :
            (isConfirmed ? `Confirmed revision ${review.confirmed_revision}.` : "Save any corrections before confirming.")}
        </p>
        <PendingStatus message={pending === "save" ? "Saving corrections" : pending === "confirm" ? "Confirming extraction" : undefined} />
        {error && <ImportRecovery trouble={error} guidance={error.guidance} />}
        {generation && <Dialog ref={generationDialog} aria-labelledby={`${headingId}-generation`}
          onCancel={(event) => { if (submitting.current) event.preventDefault(); }}
          onClose={() => generateButton.current?.focus()}>
          <h4 id={`${headingId}-generation`} className="text-lg font-semibold">Confirm source for generation</h4>
          <p className="break-words">{review.original_filename}</p>
          {generation.types && <p>Question types: {generation.types.map((type) => questionTypeLabels[type]).join(", ")}</p>}
          {unresolved.length > 0 && <>
            <p>Locations without usable text will be omitted from generation.</p>
            <ul className="list-disc ps-5">{unresolved.map((location) => <li key={location}>{location}</li>)}</ul>
          </>}
          {includedWithWarnings.length > 0 && <>
            <p>Generation will use the readable text at these locations with extraction warnings.</p>
            <ul className="list-disc ps-5">{includedWithWarnings.map((location) => <li key={location}>{location}</li>)}</ul>
          </>}
          {error && <ImportRecovery trouble={error} guidance={error.guidance} />}
          <DialogActions>
            <button type="button" className={buttonClass} data-variant="secondary" disabled={pending === "generate"}
              onClick={() => generationDialog.current?.close()}>Cancel</button>
            <button type="button" className={buttonClass} data-variant="primary" aria-disabled={!canGenerate}
              onClick={() => { void reviewImport("generate"); }}>
              <PendingSpinner pending={pending === "generate"} />
              {checkingGeneration ? "Check generation request" : "Confirm and generate"}
            </button>
          </DialogActions>
        </Dialog>}
      </>}
    </section>
  );
}
