import type { ReactNode } from "react";
import { PageTitle } from "@/src/components/ui/page-title";
import styles from "./public-frame.module.css";
import shell from "./app-shell.module.css";

export function PublicFrame({ children }: { children: ReactNode }) {
  return (
    <div className={`app-frame app-theme ${styles.frame}`}>
      <header className={styles.bar}>
        <span className={shell.brand}>
          <span className={shell.brandMark} aria-hidden="true">&lt;/&gt;</span>
          <span className={shell.brandText}>eCSkwela</span>
        </span>
      </header>
      <main className={styles.main}>{children}</main>
    </div>
  );
}

/** The centred panel. `title` uses PageTitle (focused on navigation) unless `heading` supplies its own h1. */
export function AuthPanel({ title, heading, description, footer, children }: {
  title?: string;
  heading?: ReactNode;
  description?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className={styles.panel}>
      {heading ?? (
        <div className={styles.heading}>
          <PageTitle>{title}</PageTitle>
          {description && <p>{description}</p>}
        </div>
      )}
      {children}
      {footer && <div className={styles.footer}>{footer}</div>}
    </div>
  );
}

export const publicFrameClasses = styles;
