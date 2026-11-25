"use client";

import { useActionState, type ReactNode } from "react";
import { Feedback } from "@/src/components/ui/feedback";
import type { CourseActionState } from "@/src/lib/courses/action-state";

type FormAction = (state: CourseActionState, data: FormData) => Promise<CourseActionState>;

export function CourseActionFeedback({ state }: { state: CourseActionState }) {
  if (state.status === "idle") return null;
  if (state.status === "error") {
    return (
      <div className="phase-one-error-summary">
        <Feedback kind="error" focus>{state.message}</Feedback>
        <CourseFailureReference reference={state.request_id} />
        {state.code === "STALE_REVISION" && (
          <button type="button" className="mt-2" data-phase-one-action="secondary"
            onClick={() => window.location.reload()}>Discard unsaved changes and reload</button>
        )}
      </div>
    );
  }
  return <p className="phase-one-notice" data-tone="success" role="status">{state.message}</p>;
}

export function CourseFailureReference({ reference }: { reference: string }) {
  return <p className="mt-1 break-all text-sm">Reference {reference}</p>;
}

export function CourseActionForm({
  action, fields = {}, children, label, pendingLabel, labelContext, variant = "primary", disabled = false, showSpinner = false,
}: {
  action: FormAction;
  fields?: Record<string, string | number>;
  children?: ReactNode;
  label: string;
  pendingLabel: string;
  labelContext?: string;
  variant?: "primary" | "secondary";
  disabled?: boolean;
  /** Shows a spinner before the pending label. Off by default so existing pages keep their look. */
  showSpinner?: boolean;
}) {
  const [state, runAction, pending] = useActionState(action, { status: "idle" });
  const buttonLabel = pending ? pendingLabel : label;

  return (
    <form action={runAction} aria-busy={pending} className="grid items-start justify-items-start gap-3">
      {Object.entries(fields).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
      {children}
      <button type="submit" data-phase-one-action={variant} disabled={pending || disabled}
        aria-label={labelContext ? `${buttonLabel} (${labelContext})` : undefined}>
        {pending && showSpinner && <span className="action-spinner" aria-hidden="true" />}
        {buttonLabel}
      </button>
      <CourseActionFeedback state={state} />
    </form>
  );
}
