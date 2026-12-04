"use client";

import { Button } from "@/src/components/ui/button";
import { Field } from "@/src/components/ui/field";
import { ErrorSummary } from "@/src/components/ui/error-summary";
import { formClasses as form } from "@/src/components/ui/field";
import { Notice } from "@/src/components/ui/notice";
import { useActionState, useState } from "react";
import { requestPasswordReset } from "../actions/request-password-reset";

export function ResetRequestForm() {
  const [result, action, pending] = useActionState(requestPasswordReset, { message: "" });
  const [email, setEmail] = useState("");

  return (
    <form action={action} className={form.form}>
      {result.emailError && <ErrorSummary focus={!pending} fields={[{ id: "reset-email", label: "Email address" }]}>{result.message}</ErrorSummary>}
      {!result.emailError && result.message && <Notice tone="success" role="status">{result.message}</Notice>}
      <Field id="reset-email" label="Email address" name="email" type="email" autoComplete="email" required
        error={result.emailError} value={email} onChange={(event) => setEmail(event.target.value)} />
      <Button unstyled data-phase-one-action="primary" className={form.submit} type="submit" pending={pending} pendingMessage="Sending reset link">Send reset link</Button>
    </form>
  );
}
