"use client";

import { useActionState } from "react";
import { Field } from "@/src/components/ui/field";
import { Feedback } from "@/src/components/ui/feedback";
import { verifyAuthenticator } from "./actions";

export function AuthenticatorForm({ factorId }: { factorId: string }) {
  const [verification, verify, verifying] = useActionState(verifyAuthenticator, { status: "idle" });

  return (
    <form action={verify}>
      <input type="hidden" name="factor_id" value={factorId} />
      {verification.status === "error" && <Feedback id="auth-code-error" kind="error" focus
        fields={[{ id: "auth-code", label: "Authenticator code" }]}>
        {verification.message}
      </Feedback>}
      <Field id="auth-code" label="Authenticator code" name="code" inputMode="numeric" autoComplete="one-time-code"
        pattern="[0-9]{6}" maxLength={6} required
        aria-invalid={verification.status === "error" || undefined}
        aria-describedby={verification.status === "error" ? "auth-code-error" : undefined} />
      <button type="submit" disabled={verifying}>{verifying ? "Verifying code…" : "Verify code"}</button>
    </form>
  );
}
