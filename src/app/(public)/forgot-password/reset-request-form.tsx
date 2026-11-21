"use client";

import { Field } from "@/src/components/ui/field";
import { Feedback } from "@/src/components/ui/feedback";
import { useActionState, useState } from "react";
import { requestPasswordReset } from "@/src/app/actions/password";

export function ResetRequestForm() {
  const [result, action, pending] = useActionState(requestPasswordReset, { message: "" });
  const [email, setEmail] = useState("");

  return (
    <form action={action} className="phase-one-form">
      {result.emailError && <div className="phase-one-error-summary">
        <Feedback kind="error" focus={!pending} fields={[{ id: "reset-email", label: "Email address" }]}>{result.message}</Feedback>
      </div>}
      {!result.emailError && result.message && <p className="phase-one-notice" role="status">{result.message}</p>}
      <Field id="reset-email" label="Email address" name="email" type="email" autoComplete="email" required
        error={result.emailError} value={email} onChange={(event) => setEmail(event.target.value)} />
      <button data-phase-one-action="primary" type="submit" disabled={pending}>{pending ? "Sending reset link…" : "Send reset link"}</button>
    </form>
  );
}
