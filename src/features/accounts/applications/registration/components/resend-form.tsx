"use client";

import { Button } from "@/src/components/ui/button";
import { Field } from "@/src/components/ui/field";
import { ErrorSummary } from "@/src/components/ui/error-summary";
import { formClasses as form } from "@/src/components/ui/field";
import { useActionToast } from "@/src/components/ui/toast";
import { Notice } from "@/src/components/ui/notice";
import { useActionState, useEffect, useState } from "react";
import { resendConfirmation } from "../actions/resend-confirmation";
import type { ConfirmationCooldown } from "../server/confirmation-resend.server";

export function ResendForm({ initialRetry }: { initialRetry?: ConfirmationCooldown }) {
  const [result, action, pending] = useActionState(resendConfirmation, { message: "", retry: initialRetry });
  const [email, setEmail] = useState("");
  const [now, setNow] = useState<number | null>(null);
  const retry = result.retry;
  useActionToast(result, result.emailError ? undefined : result.message, "neutral");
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
      <Field id="resend-email" label="Email address" name="email" type="email" autoComplete="email" required
        error={result.emailError} value={email} onChange={(event) => setEmail(event.target.value)} />
      <Button unstyled data-phase-one-action="primary" className={form.submit} type="submit" disabled={remaining > 0}
        aria-describedby={remaining > 0 ? "resend-availability" : undefined}
        pending={pending} pendingMessage="Resending confirmation email">
        Resend confirmation email
      </Button>
      {remaining > 0 && <Notice tone="warning" id="resend-availability">
        Available in {remaining} {remaining === 1 ? "second" : "seconds"}.
      </Notice>}
    </form>
  );
}
