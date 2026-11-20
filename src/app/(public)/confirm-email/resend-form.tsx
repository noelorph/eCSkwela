"use client";

import { Field } from "@/src/components/ui/field";
import { Feedback } from "@/src/components/ui/feedback";
import { useActionState, useEffect, useState } from "react";
import { resendConfirmation } from "@/src/app/actions/registration";

export function ResendForm() {
  const [result, action, pending] = useActionState(resendConfirmation, { message: "" });
  const [email, setEmail] = useState("");
  const [now, setNow] = useState<number | null>(null);
  const retry = result.retry;
  const remaining = retry
    ? Math.max(0, Math.min(retry.seconds, Math.ceil((retry.until - (now ?? 0)) / 1000)))
    : 0;

  useEffect(() => {
    if (!remaining) return;
    const timer = window.setTimeout(() => setNow(Date.now()), 1000);
    return () => window.clearTimeout(timer);
  }, [remaining, now]);

  return (
    <form action={action}>
      {(result.emailError || result.failed) && <Feedback kind="error" focus
        fields={result.emailError ? [{ id: "resend-email", label: "Email address" }] : undefined}>
        {result.message}
      </Feedback>}
      <Field id="resend-email" label="Email address" name="email" type="email" autoComplete="email" required
        error={result.emailError} value={email} onChange={(event) => setEmail(event.target.value)} />
      <button type="submit" disabled={pending || remaining > 0}>
        {pending ? "Resending confirmation email…" : "Resend confirmation email"}
      </button>
      {!result.emailError && !result.failed && <Feedback kind="status">{result.message}</Feedback>}
      {remaining > 0 && <p>Available in {remaining} {remaining === 1 ? "second" : "seconds"}.</p>}
    </form>
  );
}
