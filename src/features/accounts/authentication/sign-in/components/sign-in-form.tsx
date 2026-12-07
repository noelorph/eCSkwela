"use client";

import { Button } from "@/src/components/ui/button";
import { clearSensitiveFieldsOnHide } from "@/src/components/ui/clear-sensitive-fields";
import { Field } from "@/src/components/ui/field";
import { useActionToast } from "@/src/components/ui/toast";
import { ErrorSummary } from "@/src/components/ui/error-summary";
import { formClasses as form } from "@/src/components/ui/field";
import { useActionState, useState } from "react";
import { signIn } from "../actions/sign-in";

const fields = [
  { key: "email", id: "sign-in-email", label: "Email address" },
  { key: "password", id: "sign-in-password", label: "Password" },
] as const;

export function SignInForm() {
  const [result, action, pending] = useActionState(signIn, { message: "" });
  const [email, setEmail] = useState("");
  useActionToast(result, result.fields ? undefined : result.message, "error");

  return (
    <form action={action} ref={clearSensitiveFieldsOnHide} className={form.form}>
      {result.fields && <ErrorSummary focus={!pending} fields={fields.filter(({ key }) => result.fields?.[key])}>{result.message}</ErrorSummary>}
      <Field
        id="sign-in-email"
        label="Email address"
        name="email"
        type="email"
        autoComplete="username"
        error={result.fields?.email}
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        required
      />
      <Field id="sign-in-password" label="Password" name="password" type="password" autoComplete="current-password" error={result.fields?.password} required />
      <Button unstyled data-phase-one-action="primary" className={form.submit} type="submit" pending={pending} pendingMessage="Signing in">Sign in</Button>
    </form>
  );
}
