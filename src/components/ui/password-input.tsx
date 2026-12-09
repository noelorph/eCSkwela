"use client";

import { useState } from "react";
import type { ComponentPropsWithoutRef } from "react";
import styles from "./form.module.css";
import { Icon } from "./icon";

type PasswordInputProps = ComponentPropsWithoutRef<"input"> & { fieldLabel: string };

export function PasswordInput({ fieldLabel, ...input }: PasswordInputProps) {
  const [isVisible, setIsVisible] = useState(false);

  return (
    <div className={styles.passwordControl}>
      <input {...input} type={isVisible ? "text" : "password"} data-password-input
        autoCapitalize="none" spellCheck={false} />
      <button type="button" className={styles.passwordToggle} disabled={input.disabled}
        aria-label={`${isVisible ? "Hide" : "Show"} ${fieldLabel.toLowerCase()}`}
        aria-controls={input.id} onClick={() => setIsVisible((visible) => !visible)}>
        <Icon name={isVisible ? "eye-off" : "eye"} />
      </button>
    </div>
  );
}
