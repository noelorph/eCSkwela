"use client";

import { useActionState } from "react";
import { Button, buttonClass } from "@/src/components/ui/button";
import { clearSensitiveFieldsOnHide } from "@/src/components/ui/clear-sensitive-fields";
import { Dialog, DialogActions } from "@/src/components/ui/dialog";
import { Feedback } from "@/src/components/ui/feedback";
import { Field, formClasses } from "@/src/components/ui/field";
import { Link } from "@/src/components/ui/navigation-link";
import panel from "@/src/components/ui/panel.module.css";
import text from "@/src/components/ui/text.module.css";
import { ActionToast, useToast } from "@/src/components/ui/toast";
import { useFormDialog } from "@/src/components/ui/use-form-dialog";
import { PATHS } from "@/src/config/paths";
import styles from "@/src/features/accounts/profile/components/profile.module.css";
import { changePassword } from "../actions/change-password";

const fields = [
  { key: "currentPassword", id: "current-password", name: "current_password", label: "Current password", autoComplete: "current-password" },
  { key: "password", id: "change-new-password", name: "password", label: "New password", autoComplete: "new-password" },
  { key: "confirmation", id: "change-confirm-password", name: "confirmation", label: "Confirm new password", autoComplete: "new-password" },
] as const;

const feedback = {
  denied: "Sign in again before changing your password.",
  unavailable: "Your password change could not be confirmed. Try again in a moment or request a password reset.",
  failed: "Your password could not be changed. Check your current password and try again.",
};

export function ChangePasswordForm() {
  const { trigger, dialog, isOpen, open, close } = useFormDialog();
  const showToast = useToast();
  return (
    <section className={panel.panel} aria-labelledby="profile-security-heading">
      <div className={panel.panelHeader}>
        <h2 id="profile-security-heading">Security</h2>
      </div>
      <div className={`${panel.panelBody} ${styles.securityRow}`}>
        <span className={styles.securityLabel}>Password</span>
        <button ref={trigger} type="button" className={`${buttonClass} ${styles.summaryAction}`}
          aria-haspopup="dialog" onClick={open}>Change password</button>
      </div>
      {isOpen && <PasswordEditor modalRef={dialog} close={close} onSaved={() => {
        close();
        showToast("Password changed.", "success");
      }} />}
    </section>
  );
}

function PasswordEditor({ modalRef, close, onSaved }: {
  modalRef: ReturnType<typeof useFormDialog>["dialog"];
  close: () => void;
  onSaved: () => void;
}) {
  const [result, action, pending] = useActionState(async (previous: Awaited<ReturnType<typeof changePassword>>, form: FormData) => {
    const result = await changePassword(previous, form);
    if (result.status === "saved") onSaved();
    return result;
  }, { status: "idle" });
  const message = result.status === "denied" || result.status === "unavailable" || result.status === "failed"
    ? feedback[result.status] : undefined;

  function cancel() {
    if (!pending) close();
  }

  return (
    <Dialog ref={modalRef} aria-labelledby="change-password-heading"
      onCancel={(event) => { event.preventDefault(); cancel(); }}>
      <form action={action} ref={clearSensitiveFieldsOnHide} className={formClasses.form}
        onSubmit={(event) => { if (pending) event.preventDefault(); }}>
        <h2 id="change-password-heading">Change password</h2>
        {result.status === "invalid" && <div className="phase-one-error-summary">
          <Feedback kind="error" focus fields={fields.filter(({ key }) => result.fields[key])}>
            There is a problem with your submission. Review the highlighted fields.
          </Feedback>
        </div>}
        {message && <ActionToast result={result} message={message} tone="error" />}
        {fields.map(({ key, id, name, label, autoComplete }) => (
          <Field key={id} id={id} name={name} label={label} type="password" autoComplete={autoComplete} required
            readOnly={pending} error={result.status === "invalid" ? result.fields[key] : undefined} />
        ))}
        {result.status === "denied" && <Link className={text.textLink} href={PATHS.AUTH.SIGN_IN}>Sign in again</Link>}
        {result.status === "unavailable" && <Link className={text.textLink} href={PATHS.AUTH.FORGOT_PASSWORD}>Request a password reset</Link>}
        <DialogActions>
          <Button variant="primary" type="submit" pending={pending} pendingMessage="Changing password">Save password</Button>
          <Button disabled={pending} onClick={cancel}>Cancel</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
