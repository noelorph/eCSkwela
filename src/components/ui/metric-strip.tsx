import type { CSSProperties, ReactNode } from "react";
import { Icon, type IconName } from "./icon";
import styles from "./metric-strip.module.css";

export function Metric({ icon, label, value, note }: { icon: IconName; label: string; value: ReactNode; note: ReactNode }) {
  return (
    <div className={styles.metric}>
      <dt><Icon name={icon} size={16} />{label}</dt>
      <dd className={styles.metricValue}>{value}</dd>
      <dd className={styles.metricNote}>{note}</dd>
    </div>
  );
}

/** A labelled region holding Metric tiles. `count` sets the desktop column count. */
export function MetricStrip({ id, label, count = 4, children }: { id: string; label: string; count?: number; children: ReactNode }) {
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="sr-only">{label}</h2>
      <dl className={styles.metrics} style={{ "--metric-count": count } as CSSProperties}>{children}</dl>
    </section>
  );
}

export const metricStripClasses = styles;
