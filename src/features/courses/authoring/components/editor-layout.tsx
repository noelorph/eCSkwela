import type { ReactNode } from "react";
import styles from "./editor-layout.module.css";

interface EditorCompanion {
  id: string;
  title: string;
  summary: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}

export function EditorLayout({ companion, children }: { companion?: EditorCompanion; children: ReactNode }) {
  return (
    <div className={styles.container} data-editor-container>
      <div className={styles.layout} data-companion={Boolean(companion)}>
        {companion && (
          <>
            <button type="button" className={styles.disclosure} id={`${companion.id}-toggle`}
              aria-expanded={companion.open} aria-controls={companion.id} onClick={companion.onToggle}>
              <span>{companion.title} · {companion.summary}</span>
              <span aria-hidden="true">{companion.open ? "⌃" : "⌄"}</span>
            </button>
            <section id={companion.id} data-editor-companion aria-labelledby={`${companion.id}-heading`}
              data-open={companion.open} className={styles.companion}>
              <h2 id={`${companion.id}-heading`} className={styles.heading}>{companion.title}</h2>
              <p className={styles.summary}>{companion.summary}</p>
              {companion.children}
            </section>
          </>
        )}
        <div className={styles.workspace} data-editor-workspace>{children}</div>
      </div>
    </div>
  );
}
