"use client";

import { Button } from "@/src/components/ui/button";
import { clearSensitiveFieldsOnHide } from "@/src/components/ui/clear-sensitive-fields";
import { Field } from "@/src/components/ui/field";
import { ErrorSummary } from "@/src/components/ui/error-summary";
import { formClasses as form } from "@/src/components/ui/field";
import { PASSWORD_LENGTH_MESSAGE } from "../schemas/password.schema";
import { useActionState } from "react";
import { resetPassword } from "../actions/reset-password";

export function ResetForm({ formId }: { formId: string }) {
  const [{ message, invalidPassword }, action, pending] = useActionState(resetPassword.bind(null, formId), { message: "" });

  return (
    <form action={action} ref={clearSensitiveFieldsOnHide} className={form.form}>
      {message && <ErrorSummary focus={!pending} fields={invalidPassword ? [
        { id: "new-password", label: "New password" },
        { id: "confirm-password", label: "Confirm password" },
      ] : undefined}>{message}</ErrorSummary>}
      <Field id="new-password" label="New password" name="password" type="password" autoComplete="new-password"
        aria-invalid={Boolean(invalidPassword)} error={invalidPassword ? message : undefined}
        hint={invalidPassword ? undefined : PASSWORD_LENGTH_MESSAGE} required />
      <Field id="confirm-password" label="Confirm password" name="confirmation" type="password" autoComplete="new-password"
        aria-invalid={Boolean(invalidPassword)} error={invalidPassword ? message : undefined} required />
      <Button unstyled data-phase-one-action="primary" className={form.submit} type="submit" pending={pending} pendingMessage="Updating password">Update password</Button>
    </form>
  );
}
