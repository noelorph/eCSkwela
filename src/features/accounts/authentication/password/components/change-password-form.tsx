"use client";

import { useActionState } from "react";
import { clearSensitiveFieldsOnHide } from "@/src/components/ui/clear-sensitive-fields";
import { Field, formClasses } from "@/src/components/ui/field";
import { Feedback } from "@/src/components/ui/feedback";
import { changePassword } from "../actions/change-password";
import { buttonClass } from "@/src/components/ui/button";
import panel from "@/src/components/ui/panel.module.css";

const fields = [
  { key: "currentPassword", id: "current-password", name: "current_password", label: "Current password", autoComplete: "current-password" },
  { key: "password", id: "change-new-password", name: "password", label: "New password", autoComplete: "new-password" },
  { key: "confirmation", id: "change-confirm-password", name: "confirmation", label: "Confirm new password", autoComplete: "new-password" },
] as const;

export function ChangePasswordForm() {
  const [result, action, pending] = useActionState(changePassword, { status: "idle" });
  return (
    <section className={panel.panel} aria-labelledby="change-password-heading">
      <div className={panel.panelHeader}>
        <h2 id="change-password-heading">Change password</h2>
      </div>
      <form action={action} ref={clearSensitiveFieldsOnHide} className={`${panel.panelBody} ${formClasses.form}`}>
        {result.status === "invalid" && <div className="phase-one-error-summary">
          <Feedback kind="error" focus fields={fields.filter(({ key }) => result.fields[key])}>
            There is a problem with your submission. Review the highlighted fields.
          </Feedback>
        </div>}
        {fields.map(({ key, id, name, label, autoComplete }) => (
          <Field key={id} id={id} name={name} label={label} type="password" autoComplete={autoComplete} required
            error={result.status === "invalid" ? result.fields[key] : undefined} />
        ))}
        <button className={buttonClass} data-variant="primary" type="submit" disabled={pending}>
          {pending ? "Changing password…" : "Change password"}
        </button>
        {result.status === "saved" && <p className="phase-one-notice" data-tone="success" role="status">Password changed.</p>}
        {result.status === "denied" && <Feedback kind="error">Sign in again before changing your password.</Feedback>}
        {result.status === "unavailable" && <Feedback kind="error">
          Your password change could not be confirmed. Try again in a moment or request a password reset.
        </Feedback>}
        {result.status === "failed" && <Feedback kind="error">
          Your password could not be changed. Check your current password and try again.
        </Feedback>}
      </form>
    </section>
  );
}
