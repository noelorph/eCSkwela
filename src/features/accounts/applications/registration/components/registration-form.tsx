"use client";

import { Button } from "@/src/components/ui/button";
import { clearSensitiveFieldsOnHide } from "@/src/components/ui/clear-sensitive-fields";
import { Field } from "@/src/components/ui/field";
import { useActionToast } from "@/src/components/ui/toast";
import { ErrorSummary } from "@/src/components/ui/error-summary";
import { formClasses as form } from "@/src/components/ui/field";
import { useActionState, useState } from "react";
import { register } from "../actions/register";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "@/src/features/accounts/authentication/password/schemas/password.schema";

const fieldLinks = [
  { key: "fullName", id: "registration-full-name", label: "Full name" },
  { key: "email", id: "registration-email", label: "Email address" },
  { key: "password", id: "registration-password", label: "Password" },
  { key: "requestedRole", id: "requested-role-student", label: "Requested role" },
] as const;

export function RegistrationForm() {
  const [result, action, pending] = useActionState(register, { message: "" });
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"student" | "professor" | "">("");
  const roleError = result.fields?.requestedRole;
  useActionToast(result, result.fields ? undefined : result.message, "error");

  return (
    <form action={action} ref={clearSensitiveFieldsOnHide} className={form.form}>
      {result.fields && <ErrorSummary focus fields={fieldLinks.filter(({ key }) => result.fields?.[key])}>
        {result.message}
      </ErrorSummary>}
      <Field id="registration-full-name" label="Full name" name="full_name" autoComplete="name"
        error={result.fields?.fullName} value={fullName} onChange={(event) => setFullName(event.target.value)} required />
      <Field id="registration-email" label="Email address" name="email" type="email" autoComplete="email"
        error={result.fields?.email} value={email} onChange={(event) => setEmail(event.target.value)} required />
      <Field id="registration-password" label="Password" name="password" type="password" autoComplete="new-password"
        error={result.fields?.password} minLength={MIN_PASSWORD_LENGTH} maxLength={MAX_PASSWORD_LENGTH} required />
      <fieldset className={form.choices} aria-invalid={roleError ? true : undefined} aria-describedby={roleError ? "requested-role-error" : undefined}>
        <legend className={form.legend}>Requested role</legend>
        <div className={form.choiceGrid}>
          <label className={form.choice}>
            <input id="requested-role-student" type="radio" name="requested_role" value="student"
              defaultChecked={role === "student"} onChange={() => setRole("student")} required />
            Student
          </label>
          <label className={form.choice}>
            <input type="radio" name="requested_role" value="professor"
              defaultChecked={role === "professor"} onChange={() => setRole("professor")} required />
            Professor
          </label>
        </div>
        {roleError && <p id="requested-role-error" className={form.fieldError}>
          {roleError}
        </p>}
      </fieldset>
      <Button unstyled data-phase-one-action="primary" className={form.submit} type="submit" pending={pending} pendingMessage="Creating account">Create account</Button>
    </form>
  );
}
