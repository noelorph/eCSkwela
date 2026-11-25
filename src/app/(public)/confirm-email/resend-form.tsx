"use client";

import { Field } from "@/src/components/ui/field";
import { ErrorSummary } from "@/src/components/ui/error-summary";
import { formClasses as form } from "@/src/components/ui/field";
import { Notice } from "@/src/components/ui/notice";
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
    <form action={action} className={form.form}>
      {result.emailError && <ErrorSummary focus={!pending} fields={[{ id: "resend-email", label: "Email address" }]}>{result.message}</ErrorSummary>}
      {!result.emailError && result.message && <Notice tone="success" role="status">{result.message}</Notice>}
      <Field id="resend-email" label="Email address" name="email" type="email" autoComplete="email" required
        error={result.emailError} value={email} onChange={(event) => setEmail(event.target.value)} />
      <button data-phase-one-action="primary" className={form.submit} type="submit" disabled={pending || remaining > 0}
        aria-describedby={remaining > 0 ? "resend-availability" : undefined}>
        {pending ? "Resending confirmation email…" : "Resend confirmation email"}
      </button>
      {remaining > 0 && <Notice tone="warning" id="resend-availability">
        Available in {remaining} {remaining === 1 ? "second" : "seconds"}.
      </Notice>}
    </form>
  );
}
