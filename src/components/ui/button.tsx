import Link from "next/link";
import type { ComponentProps, ComponentPropsWithoutRef } from "react";
import styles from "./button.module.css";

export type ButtonVariant = "primary" | "secondary" | "destructive";

type ButtonProps = ComponentPropsWithoutRef<"button"> & {
  variant?: ButtonVariant;
  /** Disables the button and shows a spinner before the label, which should name the pending action. */
  pending?: boolean;
};

/** Action button. Defaults to `type="button"` so it never submits a form by accident. */
export function Button({ variant = "secondary", pending = false, type = "button", disabled, className, children, ...button }: ButtonProps) {
  return (
    <button {...button} type={type} disabled={pending || disabled} data-variant={variant}
      className={className ? `${styles.button} ${className}` : styles.button}>
      {pending && <span className="action-spinner" aria-hidden="true" />}
      {children}
    </button>
  );
}

/** Navigation that looks like a button. Use Button for actions. */
export function ButtonLink({ variant = "secondary", className, ...link }: ComponentProps<typeof Link> & { variant?: ButtonVariant }) {
  return <Link {...link} data-variant={variant} className={className ? `${styles.button} ${className}` : styles.button} />;
}

export const buttonClass = styles.button;
