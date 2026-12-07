import { ThemeToggle } from "@/src/components/ui/theme-toggle";
import type { ReactNode } from "react";
import styles from "@/src/features/accounts/authentication/components/public-frame.module.css";
import shell from "./app-shell.module.css";

export function PublicFrame({ children }: { children: ReactNode }) {
  return (
    <div className={`app-frame app-theme ${styles.frame}`}>
      <header className={styles.bar}>
        <span className={shell.brand}>
          <span className={shell.brandMark} aria-hidden="true">&lt;/&gt;</span>
          <span className={shell.brandText}>eCSkwela</span>
        </span>
        <ThemeToggle />
      </header>
      {children}
    </div>
  );
}
