"use client";

import { useActionState, useCallback, useId, useRef, useState } from "react";
import { Button } from "@/src/components/ui/button";
import { flushSync } from "react-dom";
import { reviewApplication } from "../actions/review-application";
import { ErrorSummary } from "@/src/components/ui/error-summary";
import { formClasses as form } from "@/src/components/ui/field";
import { Dialog, dialogClasses as dialogStyles } from "@/src/components/ui/dialog";
import { ActionToast } from "@/src/components/ui/toast";
import styles from "./application-review.module.css";

export function DecisionDialog({ id, applicant, role }: { id: string; applicant: string; role: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const dialogId = useId();
  const attachDialog = useCallback((element: HTMLDialogElement | null) => {
    if (!element) return;
    dialog.current = element;
    // Back navigation can hide this route while the native top layer stays open.
    return () => {
      opener.current = null;
      dialog.current = null;
      element.close();
    };
  }, []);
  const [decision, setDecision] = useState<"approved" | "rejected">("approved");
  const [reason, setReason] = useState("");
  const [showFeedback, setShowFeedback] = useState(false);
  const [result, action, pending] = useActionState<Awaited<ReturnType<typeof reviewApplication>>, FormData>(
    async (_previous, form) => {
      const feedback = await reviewApplication(form);
      setShowFeedback(true);
      return feedback;
    },
    { status: "idle", message: "" },
  );
  const isRejection = decision === "rejected";
  const actionLabel = isRejection ? "Reject application" : "Approve application";
  const pendingMessage = isRejection ? "Rejecting application" : "Approving application";
  const showError = showFeedback && !pending;
  const invalid = showError && result.status === "invalid";
  const reasonId = `${dialogId}-reason`;
  const description = [isRejection && `${reasonId}-help`, invalid && `${reasonId}-error`]
    .filter(Boolean).join(" ");

  function open(value: typeof decision, button: HTMLButtonElement) {
    opener.current = button;
    // The dialog must have its new title before native modal focus is announced.
    flushSync(() => {
      setDecision(value);
      setReason("");
      setShowFeedback(false);
    });
    dialog.current?.showModal();
    title.current?.focus();
  }

  return (
    <>
      <div className={styles.actions}>
        <button type="button" data-phase-one-action="primary" aria-haspopup="dialog" disabled={pending}
          onClick={(event) => open("approved", event.currentTarget)}>Approve application</button>
        <button type="button" data-phase-one-action="secondary" aria-haspopup="dialog" disabled={pending}
          onClick={(event) => open("rejected", event.currentTarget)}>Reject application</button>
      </div>
      <Dialog
        ref={attachDialog}
        aria-labelledby={`${dialogId}-heading`}
        aria-describedby={`${dialogId}-context`}
        onCancel={(event) => { if (pending) event.preventDefault(); }}
        onClose={() => opener.current?.focus()}
        onKeyDown={(event) => {
          if (event.key !== "Tab") return;
          const controls = [...event.currentTarget.querySelectorAll<HTMLElement>("a[href], textarea, button:not(:disabled)")];
          const first = controls[0];
          const last = controls.at(-1);
          const active = document.activeElement;
          if (event.shiftKey && first && (active === first || !controls.some((control) => control === active))) {
            event.preventDefault();
            last?.focus();
          } else if (!event.shiftKey && active === last) {
            event.preventDefault();
            first?.focus();
          }
        }}
      >
        <h2 ref={title} id={`${dialogId}-heading`} tabIndex={-1}>{actionLabel}</h2>
        <p className={dialogStyles.context} id={`${dialogId}-context`}>{isRejection
          ? `Reject ${applicant}’s ${role} application? The applicant will see the reason you provide.`
          : `Approve ${applicant}’s ${role} application?`}</p>
        <form className={form.form} action={action}>
          {invalid && (
            <ErrorSummary focus fields={[{ id: reasonId, label: "Review reason" }]}>
              There is a problem with your submission. Review the highlighted fields.
            </ErrorSummary>
          )}
          {showError && !invalid && result.message && <ActionToast result={result} message={result.message} tone="error" />}
          {showError && result.status === "unconfirmed" && (
            <Button unstyled data-phase-one-action="secondary" onClick={() => window.location.reload()}>
              Refresh application status
            </Button>
          )}
          <input type="hidden" name="application_id" value={id} />
          <input type="hidden" name="decision" value={decision} />
          <div className={form.field}>
            <label htmlFor={reasonId}>Review reason</label>
            {isRejection && <p className={form.hint} id={`${reasonId}-help`}>The applicant will see this reason.</p>}
            <textarea id={reasonId} name="reason" rows={4} maxLength={500} required
              value={reason} onChange={(event) => setReason(event.target.value)} readOnly={pending}
              aria-invalid={invalid || undefined} aria-describedby={description || undefined} />
            {invalid && <p id={`${reasonId}-error`} className={form.fieldError}>{result.message}</p>}
          </div>
          <div className={dialogStyles.actions}>
            <button type="button" data-phase-one-action="secondary" disabled={pending}
              onClick={() => dialog.current?.close()}>Cancel</button>
            <Button unstyled type="submit" data-phase-one-action={isRejection ? "destructive" : "primary"}
              pending={pending} pendingMessage={pendingMessage}>
              {actionLabel}
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
