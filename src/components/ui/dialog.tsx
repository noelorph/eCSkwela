import type { ComponentPropsWithRef, ReactNode } from "react";
import { ToastProvider } from "./toast";
import styles from "./dialog.module.css";

/**
 * Native modal surface. Callers open it with `showModal()` (focus trap, Escape and backdrop come
 * from the browser) and keep their own open, close and focus-return behaviour.
 */
export function Dialog({ children, className, ...dialog }: ComponentPropsWithRef<"dialog">) {
  return (
    <dialog {...dialog} className={className ? `${styles.dialog} ${className}` : styles.dialog}>
      <ToastProvider>{children}</ToastProvider>
    </dialog>
  );
}

export function DialogActions({ children }: { children: ReactNode }) {
  return <div className={styles.actions}>{children}</div>;
}

export const dialogClasses = styles;
