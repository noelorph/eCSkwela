"use client";

import { Feedback } from "@/src/components/ui/feedback";
import { useActionState } from "react";
import { resetPassword } from "@/src/app/actions/password";

export function ResetForm({ formId }: { formId: string }) {
  const [message, action, pending] = useActionState(resetPassword.bind(null, formId), "");

  return (
    <form action={action}>
      <Feedback id="password-reset-error" kind="error" focus fields={[
        { id: "new-password", label: "New password" },
        { id: "confirm-password", label: "Confirm password" },
      ]}>{message}</Feedback>
      <label htmlFor="new-password">New password</label>
      <input id="new-password" name="password" type="password" autoComplete="new-password"
        aria-invalid={Boolean(message)} aria-describedby={message ? "password-reset-error" : undefined} required />
      <label htmlFor="confirm-password">Confirm password</label>
      <input id="confirm-password" name="confirmation" type="password" autoComplete="new-password"
        aria-invalid={Boolean(message)} aria-describedby={message ? "password-reset-error" : undefined} required />
      <button type="submit" disabled={pending}>{pending ? "Updating password…" : "Update password"}</button>
    </form>
  );
}
