import { PATHS } from "@/src/config/paths";
import { RetryButton } from "@/src/components/ui/retry-button";
import { Link } from "@/src/components/ui/navigation-link";
import { EmptyState } from "@/src/components/ui/empty-state";
import { Icon } from "@/src/components/ui/icon";
import panel from "@/src/components/ui/panel.module.css";
import { StatusChip } from "@/src/components/ui/status-chip";
import table from "@/src/components/ui/data-table.module.css";
import text from "@/src/components/ui/text.module.css";
import type { ReviewApplication } from "../queries/load-review-applications.server";
import styles from "./application-review.module.css";
import { DecisionDialog } from "./decision-dialog";

const STATUS = {
  pending: { label: "Pending review", tone: "warning" },
  approved: { label: "Approved", tone: "success" },
  rejected: { label: "Rejected", tone: "danger" },
} as const;

export function ApplicationLoading() {
  return (
    <div className={styles.stack}>
      <p className="sr-only" role="status">Loading application</p>
      <div className={`${panel.panel} ${styles.record}`} aria-hidden="true">
        <span className={table.placeholder} />
        <dl className={`${table.facts} ${styles.recordFacts}`}>
          {["Email", "Requested role", "Submitted"].map((field) => (
            <div key={field}><dt>{field}</dt><dd><span className={table.placeholder} /></dd></div>
          ))}
        </dl>
      </div>
    </div>
  );
}

export function ApplicationRecord({ application, rejectionReason }: {
  application: ReviewApplication;
  rejectionReason: string | null;
}) {

  return (
    <>
      <article className={`${panel.panel} ${styles.record}`} aria-labelledby={`applicant-${application.id}`}>
        <div className={styles.recordHeading}>
          <h2 id={`applicant-${application.id}`}>{application.full_name}</h2>
          <dl>
            <dt className="sr-only">Status</dt>
            <dd><StatusChip tone={STATUS[application.status].tone}>{STATUS[application.status].label}</StatusChip></dd>
          </dl>
        </div>
        <dl className={`${table.facts} ${styles.recordFacts}`}>
          <div><dt>Email</dt><dd>{application.email}</dd></div>
          <div><dt>Requested role</dt><dd className={styles.role}>{application.requested_role}</dd></div>
          <div>
            <dt>Submitted</dt>
            <dd><time dateTime={application.created_at}>{new Date(application.created_at).toLocaleDateString()}</time></dd>
          </div>
          {application.status === "rejected" && (
            <div>
              <dt>Rejection reason</dt>
              <dd className={styles.reason}>{rejectionReason ?? "No applicant-facing reason was recorded."}</dd>
            </div>
          )}
        </dl>
        <div className={styles.recordFooter}>
          {application.status === "pending"
            ? <DecisionDialog id={application.id} applicant={application.full_name} role={application.requested_role} />
            : <p role="status">This application was already decided. No changes were made.</p>}
        </div>
      </article>
      <ReturnLink />
    </>
  );
}

export function ApplicationUnavailable() {
  return <>
    <section aria-label="Application record" className={panel.panel}>
      <div className={panel.panelBody}>
        <EmptyState icon="info" tone="danger">
          <p role="alert">Application details could not be loaded.</p>
          <div data-phase-one-action="secondary"><RetryButton /></div>
        </EmptyState>
      </div>
    </section>
    <ReturnLink />
  </>;
}

function ReturnLink() {
  return (
    <Link className={text.textLink} style={{ justifySelf: "start" }} href={PATHS.ADMIN.APPLICATIONS}>
      <Icon name="arrow-left" size={16} />Return to pending applications
    </Link>
  );
}
