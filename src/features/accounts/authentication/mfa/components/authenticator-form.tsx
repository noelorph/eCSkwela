"use client";

import { Button } from "@/src/components/ui/button";
import { useActionState } from "react";
import { clearSensitiveFieldsOnHide } from "@/src/components/ui/clear-sensitive-fields";
import { Field } from "@/src/components/ui/field";
import { useActionToast } from "@/src/components/ui/toast";
import { RetryButton } from "@/src/components/ui/retry-button";
import { ErrorSummary } from "@/src/components/ui/error-summary";
import { formClasses as form } from "@/src/components/ui/field";
import { verifyAuthenticator } from "../actions/verify-authenticator";

export function AuthenticatorForm({ factorId }: { factorId: string }) {
  const [verification, verify, verifying] = useActionState(verifyAuthenticator, { status: "idle" });

  useActionToast(verification, verification.status === "denied" || verification.status === "unavailable" ? verification.message : undefined, "error");

  return (
    <form action={verify} ref={clearSensitiveFieldsOnHide} className={form.form}>
      <input type="hidden" name="factor_id" value={factorId} />
      {verification.status === "error" && <ErrorSummary focus={!verifying}
        fields={[{ id: "auth-code", label: "Authenticator code" }]}>
        {verification.message}
      </ErrorSummary>}
      <Field id="auth-code" label="Authenticator code" name="code" inputMode="numeric" autoComplete="one-time-code"
        pattern="[0-9]{6}" maxLength={6} required
        error={verification.status === "error" ? verification.message : undefined} />
      <Button unstyled data-phase-one-action="primary" className={form.submit} type="submit" pending={verifying} pendingMessage="Verifying code">
        Verify code
      </Button>
      {verification.status === "denied" && <RetryButton />}
    </form>
  );
}
