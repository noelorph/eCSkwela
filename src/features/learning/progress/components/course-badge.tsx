import type { ReactNode } from "react";
import { Icon } from "@/src/components/ui/icon";
import { AssessmentDate } from "@/src/features/assessments/components/assessment-history";
import type { Badge } from "../schemas/completion-badge.schema";
import styles from "./course-badge.module.css";

/** One verified completion. Used on Student home and on the course progress page. */
export function CourseBadge({ badge }: { badge: Pick<Badge, "title" | "completed_at"> }) {
  return (
    <article className={styles.badge}>
      <span className={styles.icon}><Icon name="award" /></span>
      <div>
        <h3>{badge.title}</h3>
        <p className={styles.kind}>Course completion badge</p>
        <p>Completed <AssessmentDate date={badge.completed_at} /></p>
      </div>
    </article>
  );
}

export function CourseBadgeGrid({ children }: { children: ReactNode }) {
  return <div className={styles.grid}>{children}</div>;
}
