import { Link } from "@/src/components/ui/navigation-link";
import type { ReactNode } from "react";
import { Skeleton } from "@/src/components/ui/skeleton";
import { StatusChip } from "@/src/components/ui/status-chip";
import styles from "./course-card.module.css";

export function CourseCardList({ children }: { children: ReactNode }) {
  return <div className={styles.grid}><ul className={styles.list}>{children}</ul></div>;
}

export function CourseCardListSkeleton() {
  return (
    <div aria-hidden="true">
      <CourseCardList>
        {[1, 2, 3].map((key) => <li key={key}><Skeleton width="100%" height="12rem" /></li>)}
      </CourseCardList>
    </div>
  );
}

/** One catalogue entry. `href` is omitted for unavailable courses, which must not link anywhere. */
export function CourseCard({ title, href, version, summary, enrolled, action }: {
  title: string;
  href?: string;
  version?: number;
  summary?: string | null;
  enrolled?: boolean;
  action: ReactNode;
}) {
  return (
    <li className={styles.card} data-unavailable={href ? undefined : ""}>
      <div className={styles.head}>
        <div className={styles.meta}>
          {enrolled && <StatusChip tone="success">Enrolled</StatusChip>}
          {!href && <StatusChip>Unavailable</StatusChip>}
          {version !== undefined && <span className={styles.version}>v{version}</span>}
        </div>
        <h2>{href ? <Link href={href}>{title}</Link> : title}</h2>
      </div>
      {summary ? <p className={styles.summary}>{summary}</p> : <span />}
      <div className={styles.foot}>{action}</div>
    </li>
  );
}
