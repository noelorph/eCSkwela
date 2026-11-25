import type { ReactNode } from "react";
import { Icon, type IconName } from "./icon";
import styles from "./empty-state.module.css";

export function EmptyState({ icon, tone, children }: { icon: IconName; tone?: "danger"; children: ReactNode }) {
  return (
    <div className={styles.empty} data-tone={tone}>
      <span className={styles.icon}><Icon name={icon} /></span>
      {children}
    </div>
  );
}
