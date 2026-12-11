import { Link } from "@/src/components/ui/navigation-link";
import type { ReactNode } from "react";
import { StatusChip } from "@/src/components/ui/status-chip";
import styles from "./checklist.module.css";

/** A list of completion requirements, each with a text status. */
export function Checklist({ children }: { children: ReactNode }) {
  return <ul role="list" className={styles.list}>{children}</ul>;
}

export function ChecklistItem({ title, href, complete, completeLabel = "Complete" }: {
  title: string;
  href?: string;
  complete: boolean;
  completeLabel?: string;
}) {
  return (
    <li className={styles.item}>
      {href ? <Link href={href} className={styles.link}>{title}</Link> : <span>{title}</span>}
      {complete ? <StatusChip tone="success">{completeLabel}</StatusChip> : <StatusChip>To do</StatusChip>}
    </li>
  );
}
