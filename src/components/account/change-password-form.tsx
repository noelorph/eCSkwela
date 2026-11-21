"use client";

import { useActionState } from "react";
import { Field } from "@/src/components/ui/field";
import { Feedback } from "@/src/components/ui/feedback";
import { changePassword } from "@/src/app/actions/password";

const fields = [
  { key: "currentPassword", id: "current-password", name: "current_password", label: "Current password", autoComplete: "current-password" },
  { key: "password", id: "change-new-password", name: "password", label: "New password", autoComplete: "new-password" },
  { key: "confirmation", id: "change-confirm-password", name: "confirmation", label: "Confirm new password", autoComplete: "new-password" },
] as const;

function clearPasswordsOnHide(form: HTMLFormElement | null) {
  // Next can preserve this form in a hidden Activity during client navigation.
  return () => form?.reset();
}

export function ChangePasswordForm() {
  const [result, action, pending] = useActionState(changePassword, { status: "idle" });
  return (
    <section className="phase-one-panel" aria-labelledby="change-password-heading">
      <h2 id="change-password-heading">Change password</h2>
      <form action={action} ref={clearPasswordsOnHide} className="phase-one-form">
        {result.status === "invalid" && <div className="phase-one-error-summary">
          <Feedback kind="error" focus fields={fields.filter(({ key }) => result.fields[key])}>
            There is a problem with your submission. Review the highlighted fields.
          </Feedback>
        </div>}
        {fields.map(({ key, id, name, label, autoComplete }) => (
          <Field key={id} id={id} name={name} label={label} type="password" autoComplete={autoComplete} required
            error={result.status === "invalid" ? result.fields[key] : undefined} />
        ))}
        <button data-phase-one-action="primary" type="submit" disabled={pending}>
          {pending ? "Changing password…" : "Change password"}
        </button>
        {result.status === "saved" && <Feedback kind="status">Password changed.</Feedback>}
        {result.status === "denied" && <Feedback kind="error">Sign in again before changing your password.</Feedback>}
        {result.status === "failed" && <Feedback kind="error">
          Your password could not be changed. Check your current password and try again.
        </Feedback>}
      </form>
    </section>
  );
}
