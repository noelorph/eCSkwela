import { Link } from "@/src/components/ui/navigation-link";
import type { ComponentProps, ComponentPropsWithoutRef } from "react";
import { PendingSpinner } from "./pending-spinner";
import { PendingStatus } from "./pending-status";
import styles from "./button.module.css";

export type ButtonVariant = "primary" | "secondary" | "destructive";

type ButtonProps = ComponentPropsWithoutRef<"button"> & {
  variant?: ButtonVariant;
  /** Disables the action immediately and shows a delayed spinner. */
  pending?: boolean;
  /** Status announcement. Providing a message also reserves spinner space in the idle button. */
  pendingMessage?: string;
  /** Retains the surrounding screen's button styling. */
  unstyled?: boolean;
};

/** Action button. Defaults to `type="button"` so it never submits a form by accident. */
export function Button({
  variant = "secondary", pending = false, pendingMessage, type = "button", disabled, unstyled = false, className, children, ...button
}: ButtonProps) {
  const hasPendingFeedback = Boolean(pendingMessage || pending);
  return (
    <>
      <button {...button} type={type} disabled={pending || disabled} aria-busy={pending || button["aria-busy"]}
        data-variant={unstyled ? undefined : variant}
        className={[!unstyled && styles.button, hasPendingFeedback && styles.pendingControl, className].filter(Boolean).join(" ") || undefined}>
        {hasPendingFeedback && <PendingSpinner pending={pending} />}
        {children}
      </button>
      {pendingMessage && <PendingStatus message={pending ? pendingMessage : undefined} />}
    </>
  );
}

/** Navigation that looks like a button. Use Button for actions. */
export function ButtonLink({ variant = "secondary", className, ...link }: ComponentProps<typeof Link> & { variant?: ButtonVariant }) {
  return <Link {...link} data-variant={variant} className={className ? `${styles.button} ${className}` : styles.button} />;
}

export const buttonClass = styles.button;
