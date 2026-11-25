import type { ReactNode } from "react";
import { PageTitle } from "./page-title";
import styles from "./page-header.module.css";

/** The page's h1 (focused on navigation by PageTitle), a short purpose line, and optional actions. */
export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className={styles.pageHeader}>
      <div>
        <PageTitle>{title}</PageTitle>
        {description && <p>{description}</p>}
      </div>
      {actions && <div className={styles.actions}>{actions}</div>}
    </div>
  );
}

/** Same layout without a heading, for skeletons and fallbacks that must not announce a page title. */
export const pageHeaderClass = styles.pageHeader;
