import type { ComponentPropsWithoutRef } from "react";
import styles from "./form.module.css";
import { PasswordInput } from "./password-input";

type FieldProps = ComponentPropsWithoutRef<"input"> & {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  announceError?: boolean;
};

// account-field and account-field-error keep legacy pages styled until they migrate.
export function Field({ id, label, hint, error, announceError, "aria-describedby": describedBy, ...input }: FieldProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const description = [describedBy, hintId, errorId].filter(Boolean).join(" ");
  const inputProps = {
    ...input,
    id,
    "aria-invalid": error ? true : input["aria-invalid"],
    "aria-describedby": description || undefined,
  };
  return (
    <div className={`account-field ${styles.field}`}>
      <label htmlFor={id}>{label}</label>
      {input.type === "password"
        ? <PasswordInput {...inputProps} fieldLabel={label} />
        : <input {...inputProps} />}
      {hint && <p id={hintId} className={styles.hint}>{hint}</p>}
      {error && <p role={announceError ? "alert" : undefined} className={`account-field-error ${styles.fieldError}`} id={errorId}>{error}</p>}
    </div>
  );
}

export const formClasses = styles;
