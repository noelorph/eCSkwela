import styles from "./progress-bar.module.css";

export function progressPercent(done: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(100, Math.max(0, (done / total) * 100));
}

/** With a label the bar is announced as a progressbar; without one it is decorative. */
export function ProgressBar({ value, max, label, tone }: { value: number; max: number; label?: string; tone?: "success" }) {
  const fill = <span style={{ inlineSize: `${progressPercent(value, max)}%` }} />;
  if (!label) return <div className={styles.bar} data-tone={tone} aria-hidden="true">{fill}</div>;
  return (
    <div className={styles.bar} data-tone={tone} role="progressbar" aria-label={label}
      aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}>
      {fill}
    </div>
  );
}
