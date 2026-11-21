"use client";

import { clearSensitiveFieldsOnHide } from "@/src/components/ui/clear-sensitive-fields";
import { Field } from "@/src/components/ui/field";
import { Feedback } from "@/src/components/ui/feedback";
import { useActionState, useState } from "react";
import { signIn } from "./actions";

export function SignInForm() {
  const [message, action, pending] = useActionState(signIn, "");
  const [email, setEmail] = useState("");

  return (
    <form action={action} ref={clearSensitiveFieldsOnHide} className="phase-one-form">
      {message && <div className="phase-one-error-summary">
        <Feedback kind="error" focus={!pending}>{message}</Feedback>
      </div>}
      <Field
        id="sign-in-email"
        label="Email address"
        name="email"
        type="email"
        autoComplete="username"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        required
      />
      <Field id="sign-in-password" label="Password" name="password" type="password" autoComplete="current-password" required />
      <button data-phase-one-action="primary" type="submit" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</button>
    </form>
  );
}
