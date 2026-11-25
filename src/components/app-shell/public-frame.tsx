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
      {children}
    </div>
  );
}

/** The centred panel, inside the page's <main>. `title` uses PageTitle (focused on navigation) unless `heading` supplies its own h1. */
export function AuthPanel({ title, heading, description, footer, children }: {
  title?: string;
  heading?: ReactNode;
  description?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    // Each page owns its <main>: Next keeps the previous page mounted but hidden after navigation,
    // and a shared <main> would expose both pages' fields to the same landmark.
    <main className={styles.main}>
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
    </main>
  );
}

export const publicFrameClasses = styles;
