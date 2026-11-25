import type { ReactNode } from "react";
import styles from "./status-chip.module.css";

export type StatusTone = "success" | "warning" | "progress" | "danger" | "upcoming" | "neutral";

export function StatusChip({ tone = "neutral", children }: { tone?: StatusTone; children: ReactNode }) {
  return <span className={styles.chip} data-tone={tone}>{children}</span>;
}
