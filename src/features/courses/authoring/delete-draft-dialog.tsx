"use client";

import { useActionState, useId, useRef, useState, type MouseEvent } from "react";
import { flushSync } from "react-dom";
import { CourseActionFeedback } from "@/src/features/courses/course-action-form";
import type { CourseActionState } from "@/src/features/courses/action-state";

export function DeleteDraftDialog({ action, fields, heading, warning, actionLabel, pendingLabel, menuLabel, disabled, onOpen, onDeleted }: {
  action: (previous: CourseActionState, form: FormData) => Promise<CourseActionState>;
  fields: Record<string, string | number>;
  heading: string;
  warning: string;
  actionLabel: string;
  pendingLabel: string;
  menuLabel?: string;
  disabled?: boolean;
  onOpen?: () => void;
  onDeleted: (message: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const id = useId();
  const [confirmation, setConfirmation] = useState({ fields, heading, warning });
  const [showError, setShowError] = useState(false);
  const [state, submit, pending] = useActionState(async (previous: CourseActionState, form: FormData) => {
    const result = await action(previous, form);
    if (result.status === "success") {
      opener.current = null;
      dialog.current?.close();
      onDeleted(result.message);
    } else {
      setShowError(true);
    }
    return result;
  }, { status: "idle" });

  function open(event: MouseEvent<HTMLButtonElement>) {
    opener.current = event.currentTarget;
    flushSync(() => {
      setConfirmation({ fields, heading, warning });
      setShowError(false);
      onOpen?.();
    });
    dialog.current?.showModal();
    cancel.current?.focus();
  }

  const trigger = <button type="button" className="phase-one-link" aria-haspopup="dialog"
    onClick={open} disabled={disabled}>{actionLabel}</button>;

  return (
    <>
      {menuLabel ? (
        <details className="relative">
          <summary className="phase-one-link cursor-pointer" aria-label={menuLabel}>Actions</summary>
          <div className="relative z-10 rounded-lg border border-slate-300 bg-white px-3 sm:absolute sm:right-0 sm:min-w-max">
            {trigger}
          </div>
        </details>
      ) : trigger}
      <dialog ref={dialog} aria-labelledby={`${id}-heading`} aria-describedby={`${id}-help`}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-slate-300 bg-white p-5 backdrop:bg-slate-900/45"
        onCancel={(event) => { if (pending) event.preventDefault(); }} onClose={() => opener.current?.focus()}>
        <form action={submit} aria-busy={pending} className="grid gap-4">
          <h2 id={`${id}-heading`} className="text-xl font-semibold [overflow-wrap:anywhere]">{confirmation.heading}</h2>
          <p id={`${id}-help`}>{confirmation.warning}</p>
          {Object.entries(confirmation.fields).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
          {pending ? <p role="status">{pendingLabel}</p> : showError && <CourseActionFeedback state={state} />}
          <div className="flex flex-wrap gap-2">
            <button ref={cancel} type="button" data-phase-one-action="secondary" disabled={pending}
              onClick={() => dialog.current?.close()}>Cancel</button>
            <button type="submit" data-phase-one-action="destructive" disabled={pending}>{actionLabel}</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
