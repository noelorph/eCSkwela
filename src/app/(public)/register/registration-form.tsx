"use client";

import { Field } from "@/src/components/ui/field";
import { Feedback } from "@/src/components/ui/feedback";
import { useActionState, useState } from "react";
import { register } from "@/src/app/actions/registration";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "@/src/lib/validation/password";
import styles from "./registration.module.css";

const fieldLinks = [
  { key: "fullName", id: "full-name", label: "Full name" },
  { key: "email", id: "email", label: "Email address" },
  { key: "password", id: "password", label: "Password" },
  { key: "requestedRole", id: "requested-role-student", label: "Requested role" },
] as const;

function clearPasswordOnHide(form: HTMLFormElement | null) {
  const password = form?.elements.namedItem("password");
  if (password instanceof HTMLInputElement) {
    return () => { password.value = ""; };
  }
}

export function RegistrationForm() {
  const [result, action, pending] = useActionState(register, { message: "" });
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"student" | "professor" | "">("");
  const roleError = result.fields?.requestedRole;

  return (
    <form action={action} ref={clearPasswordOnHide} className={`phase-one-form ${styles.form}`}>
      {result.message && <div className="phase-one-error-summary">
        <Feedback kind="error" focus fields={fieldLinks.filter(({ key }) => result.fields?.[key])}>
          {result.message}
        </Feedback>
      </div>}
      <Field id="full-name" label="Full name" name="full_name" autoComplete="name" maxLength={200}
        error={result.fields?.fullName} value={fullName} onChange={(event) => setFullName(event.target.value)} required />
      <Field id="email" label="Email address" name="email" type="email" autoComplete="email"
        error={result.fields?.email} value={email} onChange={(event) => setEmail(event.target.value)} required />
      <Field id="password" label="Password" name="password" type="password" autoComplete="new-password"
        error={result.fields?.password} minLength={MIN_PASSWORD_LENGTH} maxLength={MAX_PASSWORD_LENGTH} required />
      <fieldset aria-invalid={roleError ? true : undefined} aria-describedby={roleError ? "requested-role-error" : undefined}>
        <legend>Requested role</legend>
        <div className={styles.roleOptions}>
          <label className={styles.roleOption}>
            <input id="requested-role-student" type="radio" name="requested_role" value="student"
              defaultChecked={role === "student"} onChange={() => setRole("student")} required />
            Student
          </label>
          <label className={styles.roleOption}>
            <input type="radio" name="requested_role" value="professor"
              defaultChecked={role === "professor"} onChange={() => setRole("professor")} required />
            Professor
          </label>
        </div>
        {roleError && <p id="requested-role-error" className={styles.roleError}>
          {roleError}
        </p>}
      </fieldset>
      <button data-phase-one-action="primary" type="submit" disabled={pending}>
        {pending ? "Creating account…" : "Create account"}
      </button>
    </form>
  );
}
