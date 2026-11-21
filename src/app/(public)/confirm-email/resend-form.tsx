"use client";

import { Field } from "@/src/components/ui/field";
import { Feedback } from "@/src/components/ui/feedback";
import { useActionState, useEffect, useState } from "react";
import { resendConfirmation } from "@/src/app/actions/registration";
import type { ConfirmationCooldown } from "@/src/lib/accounts/confirmation-resend";

export function ResendForm({ initialRetry }: { initialRetry?: ConfirmationCooldown }) {
  const [result, action, pending] = useActionState(resendConfirmation, { message: "", retry: initialRetry });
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
      {result.emailError && <Feedback kind="error" focus fields={[{ id: "resend-email", label: "Email address" }]}>
        {result.message}
      </Feedback>}
      <Field id="resend-email" label="Email address" name="email" type="email" autoComplete="email" required
        error={result.emailError} value={email} onChange={(event) => setEmail(event.target.value)} />
      <button type="submit" disabled={pending || remaining > 0}>
        {pending ? "Resending confirmation email…" : "Resend confirmation email"}
      </button>
      {!result.emailError && <Feedback kind="status">{result.message}</Feedback>}
      {remaining > 0 && <p>Available in {remaining} {remaining === 1 ? "second" : "seconds"}.</p>}
    </form>
  );
}
