"use client";

import { Button } from "@/src/components/ui/button";
import { clearSensitiveFieldsOnHide } from "@/src/components/ui/clear-sensitive-fields";
import { Field } from "@/src/components/ui/field";
import { ErrorSummary } from "@/src/components/ui/error-summary";
import { formClasses as form } from "@/src/components/ui/field";
import { useActionState, useState } from "react";
import { signIn } from "../actions/sign-in";

export function SignInForm() {
  const [message, action, pending] = useActionState(signIn, "");
  const [email, setEmail] = useState("");

  return (
    <form action={action} ref={clearSensitiveFieldsOnHide} className={form.form}>
      {message && <ErrorSummary focus={!pending}>{message}</ErrorSummary>}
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
      <Button unstyled data-phase-one-action="primary" className={form.submit} type="submit" pending={pending} pendingMessage="Signing in">Sign in</Button>
    </form>
  );
}
