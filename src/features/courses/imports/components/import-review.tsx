import { useId, useState, type Dispatch, type Ref, type SetStateAction } from "react";
import { useActionToast, useToast } from "@/src/components/ui/toast";
import { buttonClass } from "@/src/components/ui/button";
import { PendingSpinner } from "@/src/components/ui/pending-spinner";
import { PendingStatus } from "@/src/components/ui/pending-status";
import { formClasses } from "@/src/components/ui/field";
import type { DraftLessonInput } from "@/src/features/courses/authoring/schemas/course-draft.schema";
import type { ExtractionReview } from "@/src/infrastructure/processing/import-contract";
import { confirmCourseImport } from "../actions/confirm-course-import";
import { saveCourseImportCorrections } from "../actions/save-course-import-corrections";
import type { ImportRequestError } from "../api/read-import-request-error";
import { ImportRecovery, ImportWarnings } from "./import-feedback";
import { SOURCE_METHOD_LABELS, sourceLocation } from "./lesson-source-details";

export type ImportCorrections = Record<string, string>;
export type ImportReviewIntent = "save" | "confirm";
export type UseImportSource = (text: string, segmentId: string, reviewRevision: number) => void;
export type ImportSourceReference = NonNullable<DraftLessonInput["source_ref"]>;

export function ImportReview({ review, draftRevision, edits, setEdits, regionRef, pending, setPending, isImporting, canWrite,
  sourceToUpdate, onUseSource, onStale, onSaved }: {
  review: ExtractionReview;
  draftRevision: number;
  edits: ImportCorrections;
  setEdits: Dispatch<SetStateAction<ImportCorrections>>;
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
  const [error, setError] = useState<(ImportRequestError & { guidance?: string }) | null>(null);
  const showToast = useToast();
  useActionToast(error, error?.message, "error");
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

  async function reviewImport(intent: ImportReviewIntent) {
    if (intent === "save" ? !canSave : !canConfirm) return;
    setError(null);
    setPending(intent);
    const request = { runId: review.id, draftRevision, reviewRevision: review.review_revision };
    try {
      const result = intent === "save"
        ? await saveCourseImportCorrections({ ...request, corrections: { ...review.corrected_text, ...edits } })
        : await confirmCourseImport(request);
      if (result.status === "error") {
        if (result.code === "STALE_REVISION" || result.code === "UNAVAILABLE") onStale();
        setError(result.code === "STALE_REVISION" && hasEdits ? {
          ...result,
          message: `Copy your unsaved corrections first. ${result.message}`,
          guidance: "Copy the corrections you want to keep before loading the saved review.",
        } : result.code === "UNAVAILABLE" ? {
          ...result,
          guidance: "Check the saved extraction revision before submitting the change again.",
        } : result);
        return;
      }
      onSaved(result.review);
      setEdits({});
      showToast(intent === "save" ? "Corrections saved." : "Extraction confirmed.", "success");
    } catch {
      onStale();
      setError({
        message: "This change could not be confirmed. Check the saved extraction before trying again.",
        guidance: "Check the saved extraction revision before submitting the change again.",
      });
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
            className={`${buttonClass} aria-disabled:opacity-60`} onClick={() => { void reviewImport("save"); }}>
            <PendingSpinner pending={pending === "save"} />
            Save corrections
          </button>
          <button type="button" data-variant="secondary" aria-disabled={!canDiscard}
            className={`${buttonClass} aria-disabled:opacity-60`} onClick={() => {
              if (!canDiscard) return;
              setEdits({});
              setError(null);
              showToast("Unsaved corrections discarded.", "neutral");
            }}>Discard corrections</button>
          <button type="button" data-variant="primary" aria-disabled={!canConfirm}
            className={`${buttonClass} aria-disabled:opacity-60`} onClick={() => { void reviewImport("confirm"); }}>
            <PendingSpinner pending={pending === "confirm"} />
            Confirm extraction
          </button>
        </div>
        <p className="text-sm text-muted-foreground" role="status" aria-atomic="true">
          {hasEdits ? "Unsaved corrections." :
            (isConfirmed ? `Confirmed revision ${review.confirmed_revision}.` : "Save any corrections before confirming.")}
        </p>
        <PendingStatus message={pending === "save" ? "Saving corrections" : pending === "confirm" ? "Confirming extraction" : undefined} />
        {error && <ImportRecovery trouble={error} guidance={error.guidance} />}
      </>}
    </section>
  );
}
