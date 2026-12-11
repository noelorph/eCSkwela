"use client";

import { useActionState, useId, useRef, useState, type MouseEvent } from "react";
import { flushSync } from "react-dom";
import { CourseActionFeedback } from "@/src/features/courses/shared/components/course-action-form";
import type { CourseActionState } from "@/src/features/courses/shared/types/action-state";
import { Button, buttonClass } from "@/src/components/ui/button";
import text from "@/src/components/ui/text.module.css";
import { Dialog, DialogActions } from "@/src/components/ui/dialog";
import { useToast } from "@/src/components/ui/toast";
import { Icon } from "@/src/components/ui/icon";
import styles from "./delete-draft-dialog.module.css";

export function DeleteDraftDialog({ action, fields, heading, warning, actionLabel, pendingMessage, menuLabel, disabled, onDeleted }: {
  action: (previous: CourseActionState, form: FormData) => Promise<CourseActionState>;
  fields: Record<string, string | number>;
  heading: string;
  warning: string;
  actionLabel: string;
  pendingMessage: string;
  menuLabel?: string;
  disabled?: boolean;
  onDeleted: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const id = useId();
  const showToast = useToast();
  const [confirmation, setConfirmation] = useState({ fields, heading, warning });
  const [showError, setShowError] = useState(false);
  const [state, submit, pending] = useActionState(async (previous: CourseActionState, form: FormData) => {
    const result = await action(previous, form);
    if (result.status === "success") {
      opener.current = null;
      dialog.current?.close();
      onDeleted();
      showToast(result.message, "success");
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
    });
    dialog.current?.showModal();
    cancel.current?.focus();
  }

  const trigger = <button type="button" className={menuLabel ? styles.menuItem : text.textLink} aria-haspopup="dialog"
    onClick={open} disabled={disabled}>{actionLabel}</button>;

  return (
    <>
      {menuLabel ? (
        <details className={styles.menu}>
          <summary aria-label={menuLabel}>Actions<Icon name="chevron" size={16} /></summary>
          <div className={styles.menuItems}>
            {trigger}
          </div>
        </details>
      ) : trigger}
      <Dialog ref={dialog} aria-labelledby={`${id}-heading`} aria-describedby={`${id}-help`}
        onCancel={(event) => { if (pending) event.preventDefault(); }} onClose={() => opener.current?.focus()}>
        <form action={submit} className={styles.body}>
          <h2 id={`${id}-heading`}>{confirmation.heading}</h2>
          <p id={`${id}-help`}>{confirmation.warning}</p>
          {Object.entries(confirmation.fields).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
          {!pending && showError && <CourseActionFeedback state={state} />}
          <DialogActions>
            <button ref={cancel} type="button" className={buttonClass} data-variant="secondary" disabled={pending}
              onClick={() => dialog.current?.close()}>Cancel</button>
            <Button type="submit" variant="destructive" pending={pending} pendingMessage={pendingMessage}>{actionLabel}</Button>
          </DialogActions>
        </form>
      </Dialog>
    </>
  );
}
