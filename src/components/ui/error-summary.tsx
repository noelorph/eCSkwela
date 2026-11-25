"use client";

import type { ComponentProps } from "react";
import { Feedback } from "./feedback";
import styles from "./form.module.css";

/** Form-level error with optional links to each invalid field. Focuses itself when `focus` is set. */
export function ErrorSummary(props: Omit<ComponentProps<typeof Feedback>, "kind">) {
  return <div className={styles.errorSummary}><Feedback kind="error" {...props} /></div>;
}
