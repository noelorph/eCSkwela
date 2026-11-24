"use client";

import { useActionState } from "react";
import { clearSensitiveFieldsOnHide } from "@/src/components/ui/clear-sensitive-fields";
import { Field } from "@/src/components/ui/field";
import { Feedback } from "@/src/components/ui/feedback";
import { verifyAuthenticator } from "./actions";

export function AuthenticatorForm({ factorId }: { factorId: string }) {
  const [verification, verify, verifying] = useActionState(verifyAuthenticator, { status: "idle" });

  return (
    <form action={verify} ref={clearSensitiveFieldsOnHide} className="phase-one-form">
      <input type="hidden" name="factor_id" value={factorId} />
      {verification.status !== "idle" && <div className="phase-one-error-summary">
        <Feedback kind="error" focus={!verifying}
          fields={verification.status === "error" ? [{ id: "auth-code", label: "Authenticator code" }] : undefined}>
          {verification.message}
        </Feedback>
      </div>}
      <Field id="auth-code" label="Authenticator code" name="code" inputMode="numeric" autoComplete="one-time-code"
        pattern="[0-9]{6}" maxLength={6} required
        error={verification.status === "error" ? verification.message : undefined} />
      <button data-phase-one-action="primary" type="submit" disabled={verifying}>
        {verifying ? "Verifying code…" : "Verify code"}
      </button>
    </form>
  );
}
