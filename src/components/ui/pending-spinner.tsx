import { PENDING_DELAY_MS } from "./pending-delay";
import styles from "./pending-spinner.module.css";

export function PendingSpinner({ pending }: { pending: boolean }) {
  return (
    <span className={styles.slot} data-pending-spinner="" aria-hidden="true">
      {pending && (
        <span className={styles.reveal} style={{ animationDuration: `${PENDING_DELAY_MS}ms` }}>
          <span className={`action-spinner ${styles.spinner}`} />
        </span>
      )}
    </span>
  );
}
