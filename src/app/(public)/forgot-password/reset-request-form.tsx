"use client";

import { Field } from "@/src/components/ui/field";
import { Feedback } from "@/src/components/ui/feedback";
import { useActionState, useState } from "react";
import { requestPasswordReset } from "@/src/app/actions/password";

export function ResetRequestForm() {
  const [result, action, pending] = useActionState(requestPasswordReset, { message: "" });
  const [email, setEmail] = useState("");

  return (
    <form action={action}>
      {result.emailError && <Feedback kind="error" focus fields={[{ id: "reset-email", label: "Email address" }]}>
        {result.message}
      </Feedback>}
      <Field id="reset-email" label="Email address" name="email" type="email" autoComplete="email" required
        error={result.emailError} value={email} onChange={(event) => setEmail(event.target.value)} />
      <button type="submit" disabled={pending}>{pending ? "Sending reset link…" : "Send reset link"}</button>
      {!result.emailError && <Feedback kind="status">{result.message}</Feedback>}
    </form>
  );
}
