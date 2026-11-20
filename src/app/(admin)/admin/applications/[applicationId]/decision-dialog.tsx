"use client";

import { useActionState, useRef, useState } from "react";
import { reviewApplication } from "@/src/app/actions/applications";
import { Feedback } from "@/src/components/ui/feedback";

export function DecisionDialog({ id, applicant, role }: { id: string; applicant: string; role: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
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
  const invalid = showFeedback && result.status === "invalid";
  const description = [decision === "rejected" && "rejection-reason-help", invalid && "decision-reason-error"]
    .filter(Boolean).join(" ");

  function open(value: typeof decision) {
    setDecision(value);
    setReason("");
    setShowFeedback(false);
    dialog.current?.showModal();
    title.current?.focus();
  }

  return (
    <>
      <button type="button" onClick={() => open("approved")}>Approve application</button>
      <button type="button" onClick={() => open("rejected")}>Reject application</button>
      <dialog ref={dialog} aria-labelledby="decision-heading" onCancel={(event) => {
        if (pending) event.preventDefault();
      }} onKeyDown={(event) => {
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
      }}>
        <h2 ref={title} id="decision-heading" tabIndex={-1}>{decision === "approved" ? "Approve application" : "Reject application"}</h2>
        <p>{decision === "approved"
          ? `Approve ${applicant}’s ${role} application?`
          : `Reject ${applicant}’s ${role} application? The applicant will see the reason you provide.`}</p>
        <form action={action}>
          {showFeedback && <Feedback kind="error" focus
            fields={invalid ? [{ id: "decision-reason", label: "Review reason" }] : undefined}>
            {invalid ? "There is a problem with your submission. Review the highlighted fields." : result.message}
          </Feedback>}
          <input type="hidden" name="application_id" value={id} />
          <input type="hidden" name="decision" value={decision} />
          <label htmlFor="decision-reason">Review reason</label>
          {decision === "rejected" && <p id="rejection-reason-help">The applicant will see this reason.</p>}
          <textarea id="decision-reason" name="reason" maxLength={500} required
            value={reason} onChange={(event) => setReason(event.target.value)} readOnly={pending}
            aria-invalid={invalid || undefined} aria-describedby={description || undefined} />
          {invalid && <p id="decision-reason-error" className="account-field-error">{result.message}</p>}
          <button type="button" disabled={pending} onClick={() => dialog.current?.close()}>Cancel</button>
          <button type="submit" disabled={pending} className={decision === "rejected" ? "account-destructive" : undefined}>
            {decision === "approved"
              ? (pending ? "Approving application…" : "Approve application")
              : (pending ? "Rejecting application…" : "Reject application")}
          </button>
        </form>
      </dialog>
    </>
  );
}
