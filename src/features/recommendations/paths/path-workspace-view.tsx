"use client";

import { useId, useLayoutEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, buttonClass } from "@/src/components/ui/button";
import { Dialog, DialogActions } from "@/src/components/ui/dialog";
import { Link } from "@/src/components/ui/navigation-link";
import { StatusChip } from "@/src/components/ui/status-chip";
import { useToast } from "@/src/components/ui/toast";
import actions from "@/src/components/ui/actions.module.css";
import panel from "@/src/components/ui/panel.module.css";
import text from "@/src/components/ui/text.module.css";
import { PATHS } from "@/src/config/paths";
import { removePath, savePathInterest, savePathRevision, sendPathMessage } from "./path-actions";
import { PathCourseDetails, PathCourseList } from "./path-course-list";
import { PathDiagram } from "./path-diagram";
import { displayedRevision, displayedSequence } from "./path-presentation";
import type { PathCourseView, PathWorkspace } from "./path-workspace.types";
import { type FinishedJob, useRecommendationStatus } from "./use-recommendation-status";
import styles from "./path-workspace.module.css";

export function PathWorkspaceView({ workspace }: { workspace: PathWorkspace }) {
  const { id: pathId, title, turns, accepted, latest, latestJob, diagnosticRequired } = workspace;
  const router = useRouter();
  const toast = useToast();
  const id = useId();
  const confirmDelete = useRef<HTMLDialogElement>(null);
  const cancelDelete = useRef<HTMLButtonElement>(null);
  const request = useRef<{ input: string; key: string } | null>(null);
  const interestRequest = useRef<{ input: string; key: string } | null>(null);
  const [message, setMessage] = useState("");
  const [interest, setInterest] = useState("");
  const [view, setView] = useState<"list" | "diagram">("diagram");
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [showNextPreview, setShowNextPreview] = useState<{ previousId: string | null } | null>(null);
  const [queued, setQueued] = useState<{ id: string; previousRevisionId: string | null; requestText: string } | null>(null);
  const [finished, setFinished] = useState<(FinishedJob & { requestText: string | undefined }) | null>(null);
  const [outage, setOutage] = useState(false);
  const [diagnostic, setDiagnostic] = useState(false);
  const [stale, setStale] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const currentJobId = queued?.id ?? (latestJob?.status === "pending" ? latestJob.jobId : null);
  const jobId = currentJobId === finished?.jobId ? null : currentJobId;
  const hasNewPreview = showNextPreview && showNextPreview.previousId !== latest?.id;
  const revision = displayedRevision(workspace, hasNewPreview ? latest?.id ?? null : previewId);
  const sequence = revision && displayedSequence(revision);
  const isSaved = Boolean(revision && revision.id === accepted?.id);
  const hasAlternative = Boolean(accepted && latest && accepted.id !== latest.id);

  useLayoutEffect(() => {
    const dialog = confirmDelete.current;
    return () => {
      // Next can retain this workspace while hidden. Reopening starts on its saved revision.
      setPreviewId(null);
      setShowNextPreview(null);
      dialog?.close();
    };
  }, []);

  useRecommendationStatus(pathId, jobId, (job) => {
    setFinished({ ...job, requestText: queued?.requestText ?? latestJob?.requestText });
    setQueued(null);
    if (job.status === "succeeded") {
      const previousId = queued ? queued.previousRevisionId : latest?.id ?? null;
      setShowNextPreview({ previousId });
      setStale(null);
    }
    router.refresh();
  }, setOutage);

  function run(action: () => Promise<void>, fallback: string) {
    startTransition(async () => {
      try {
        await action();
      } catch {
        toast(fallback, "error");
      }
    });
  }

  function send(value: string, courseId: string | null = null, retryJobId?: string) {
    const content = value.trim();
    if (!content || pending || jobId) return;
    const displayedRevisionId = revision?.id ?? null;
    const input = JSON.stringify([content, displayedRevisionId, courseId, retryJobId]);
    if (request.current?.input !== input) request.current = { input, key: crypto.randomUUID() };
    const requestKey = request.current.key;
    run(async () => {
      const result = await sendPathMessage({ pathId, requestKey, text: content, displayedRevisionId, courseId, ...(retryJobId ? { retryJobId } : {}) });
      if (result.status !== "unavailable") request.current = null;
      if (result.status === "queued" || result.status === "answered") {
        if (!courseId) setMessage("");
        setDiagnostic(false);
        if (result.status === "queued") {
          setOutage(false);
          setQueued({ id: result.jobId, previousRevisionId: latest?.id ?? null, requestText: content });
          if (finished?.jobId !== result.jobId) setFinished(null);
        }
        return;
      }
      if (result.status === "diagnostic_required") {
        setDiagnostic(true);
      } else {
        toast(result.message ?? "Your message could not be confirmed. Try again.", "error");
        if (result.status === "conflict") router.refresh();
      }
    }, "Your message could not be confirmed. Try again.");
  }

  function askWhy(course: PathCourseView) {
    send(`Why this course? ${course.title}`, course.courseId);
  }

  function accept() {
    if (!revision) return;
    run(async () => {
      const result = await savePathRevision({ pathId, revisionId: revision.id, expectedAcceptedRevisionId: accepted?.id ?? null });
      if (result.status === "accepted") {
        setStale(null);
        setShowNextPreview(null);
        setPreviewId(null);
        toast(accepted ? "Saved path replaced." : "Path saved.", "success");
      } else if (result.status === "stale" || result.status === "conflict") {
        setStale(result.message ?? "This preview changed or its course versions are out of date. Request a fresh preview.");
        router.refresh();
      } else {
        toast(result.message ?? "Saving the path could not be confirmed. Try again.", "error");
      }
    }, "Saving the path could not be confirmed. Try again.");
  }

  function saveInterest() {
    const input = interest.trim();
    if (!input) return;
    if (interestRequest.current?.input !== input) interestRequest.current = { input, key: crypto.randomUUID() };
    const key = interestRequest.current.key;
    run(async () => {
      const result = await savePathInterest(key, input);
      if (result.status === "saved") {
        setInterest("");
        interestRequest.current = null;
        toast("Interest saved to your profile.", "success");
      } else {
        toast("message" in result ? result.message : "Saving the interest could not be confirmed. Try again.", "error");
      }
    }, "Saving the interest could not be confirmed. Try again.");
  }

  function remove() {
    startTransition(async () => {
      try {
        const result = await removePath(pathId);
        if (result.status === "deleted") {
          confirmDelete.current?.close();
          router.replace(PATHS.STUDENT.PATHS);
          toast("Path deleted.", "success");
        } else {
          setDeleteError(result.message ?? "Deleting the path could not be confirmed. Try again.");
        }
      } catch {
        setDeleteError("Deleting the path could not be confirmed. Try again.");
      }
    });
  }

  const canSend = !pending && !jobId && finished?.status !== "access_denied" && finished?.status !== "not_found";
  const recentJob = finished?.jobId === latestJob?.jobId || !latestJob ? finished : latestJob;
  const failure = recentJob?.status === "failed" ? recentJob : null;
  const retry = canSend && failure?.requestText ? { jobId: failure.jobId, text: failure.requestText } : null;
  const question = { onWhy: askWhy, whyDisabled: !canSend };

  return (
    <div className={styles.workspace}>
      <section className={panel.panel} aria-labelledby={`${id}-conversation`}>
        <div className={panel.panelHeader}><h2 id={`${id}-conversation`}>Conversation</h2></div>
        <div className={panel.panelBody}>
          <div role="log" aria-label="Path conversation" className={styles.conversation}>
            {turns.map((turn) => (
              <div key={turn.id} className={styles.turn} data-role={turn.role}>
                <p className={text.label}>{turn.role === "student" ? "You" : "Assistant"}</p>
                <p>{turn.text}</p>
              </div>
            ))}
          </div>
          {turns.length === 0 && <p>Describe what you want to learn to get started.</p>}
          <div role="status">
            {jobId && (outage ? "Checking preview status is temporarily unavailable. We’ll check again shortly."
              : latestJob?.jobId === jobId && latestJob.dispatchMode === "live" ? "Preparing your OpenAI preview…" : "Preparing your preview…")}
            {!jobId && failure && (failure.message ?? "The preview could not be prepared. Try your request again.")}
            {!jobId && finished?.status === "access_denied" && "Access has changed. Reload to check your account."}
            {!jobId && finished?.status === "not_found" && "The preview request is no longer available. Reload to check the path."}
          </div>
          {retry && <Button onClick={() => send(retry.text, null, retry.jobId)}>Retry preview</Button>}
          {(diagnostic || diagnosticRequired) && (
            <Link className={text.textLink} href={PATHS.STUDENT.DIAGNOSTIC}>Go to diagnostic</Link>
          )}
          <form className={styles.form} action={() => send(message)}>
            <label htmlFor={`${id}-message`}>Message</label>
            <textarea id={`${id}-message`} rows={3} maxLength={2_000} value={message} onChange={(event) => setMessage(event.target.value)} required />
            <div className={actions.actions}>
              <Button type="submit" variant="primary" pending={pending} pendingMessage="Working" disabled={!canSend}>Send</Button>
              {revision && (
                <Button onClick={() => send("I would like a refresher for this path.")} disabled={!canSend}>Ask for a refresher</Button>
              )}
            </div>
          </form>
          <form className={styles.form} action={saveInterest}>
            <label htmlFor={`${id}-interest`}>Interest</label>
            <input id={`${id}-interest`} value={interest} onChange={(event) => setInterest(event.target.value)} required />
            <div><Button type="submit" disabled={pending}>Save interest</Button></div>
          </form>
        </div>
      </section>
      <section className={panel.panel} aria-labelledby={`${id}-plan`}>
        <div className={panel.panelHeader}>
          <h2 id={`${id}-plan`}>{revision ? title : "Path preview"}</h2>
          {revision && <StatusChip tone={isSaved ? "success" : "progress"}>{isSaved ? "Saved" : "Preview"}</StatusChip>}
        </div>
        <div className={panel.panelBody}>
          {revision ? (
            <>
              {revision.dispatchMode === "live" && <p className={text.label}>Generated with OpenAI</p>}
              <p>{revision.explanation}</p>
              {revision.catalogueGaps.length > 0 && (
                <div>
                  <h3>Catalogue gaps</h3>
                  <ul className={styles.bullets}>{revision.catalogueGaps.map((gap) => <li key={gap}>{gap}</li>)}</ul>
                </div>
              )}
              {sequence && sequence.required.courses.length > 0 && (
                <>
                  <div role="group" aria-label="Path view" className={actions.actions}>
                    <Button className={styles.viewButton} aria-pressed={view === "diagram"} onClick={() => setView("diagram")}>Path diagram</Button>
                    <Button className={styles.viewButton} aria-pressed={view === "list"} onClick={() => setView("list")}>Course list</Button>
                  </div>
                  {view === "diagram" ? <PathDiagram key={revision.id} revision={sequence.required} {...question} />
                    : <PathCourseList courses={sequence.required.courses} {...question} />}
                </>
              )}
              {sequence && sequence.optional.length > 0 && (
                <section aria-label="Optional practice">
                  <h3>Optional practice</h3>
                  {sequence.optional.map((course) => <PathCourseDetails key={course.courseId} course={course} {...question} />)}
                </section>
              )}
            </>
          ) : <p>Your preview will appear here after you describe your goal.</p>}
          {stale && (
            <div>
              <p role="status">{stale}</p>
              <Button disabled={!canSend} onClick={() => send("Generate a fresh preview for this path.")}>Request fresh preview</Button>
            </div>
          )}
          <div className={actions.actions}>
            {revision && !isSaved && !stale && (
              <Button variant="primary" onClick={accept} disabled={!canSend}>{accepted ? "Replace saved path" : "Accept path"}</Button>
            )}
            {hasAlternative && (
              <Button onClick={() => {
                setShowNextPreview(null);
                setPreviewId(isSaved ? latest?.id ?? null : null);
              }}>{isSaved ? "View latest preview" : "View saved path"}</Button>
            )}
            <Button variant="destructive" disabled={pending} aria-haspopup="dialog" onClick={() => {
              setDeleteError(null);
              confirmDelete.current?.showModal();
              cancelDelete.current?.focus();
            }}>Delete path</Button>
          </div>
        </div>
      </section>
      <Dialog ref={confirmDelete} aria-labelledby={`${id}-delete`} aria-describedby={`${id}-delete-description`}
        onCancel={(event) => { if (pending) event.preventDefault(); }}>
        <h2 id={`${id}-delete`}>Delete path</h2>
        <p id={`${id}-delete-description`}>Remove this path and its conversation from your workspace. Your enrollments, progress, assessment history, completions, and badges are kept.</p>
        {deleteError && <p role="alert">{deleteError}</p>}
        <DialogActions>
          <button ref={cancelDelete} type="button" className={buttonClass} data-variant="secondary" disabled={pending}
            onClick={() => confirmDelete.current?.close()}>Cancel</button>
          <Button variant="destructive" pending={pending} pendingMessage="Deleting path" onClick={remove}>Delete path</Button>
        </DialogActions>
      </Dialog>
    </div>
  );
}
