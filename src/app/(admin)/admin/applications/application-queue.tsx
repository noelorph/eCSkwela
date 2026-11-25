import { RetryButton } from "@/src/components/ui/retry-button";
import Link from "next/link";
import type { ReactNode } from "react";
import { EmptyState } from "@/src/components/ui/empty-state";
import { Notice } from "@/src/components/ui/notice";
import panel from "@/src/components/ui/panel.module.css";
import { StatusChip } from "@/src/components/ui/status-chip";
import table from "@/src/components/ui/data-table.module.css";
import type { loadReviewApplications } from "@/src/lib/accounts/applications";
import styles from "./application-review.module.css";

export const PAGE_SIZE = 50;
const TABLE_COLUMNS = ["Name", "Email", "Requested role", "Submitted", "Action"];

function ApplicationTable({ children, loading }: { children: ReactNode; loading?: boolean }) {
  return (
    <div className={`${table.table} ${styles.columns}`} aria-hidden={loading}>
      <table>
        <caption className="sr-only">Applications awaiting review</caption>
        <thead>
          <tr>{TABLE_COLUMNS.map((column) => <th scope="col" key={column}>{column}</th>)}</tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function ApplicationsLoading() {
  const rows = Array.from({ length: 5 }, (_, index) => index);
  return (
    <div className={styles.stack}>
      <p role="status" className={styles.muted}>Loading applications…</p>
      <ApplicationTable loading>
        {rows.map((row) => (
          <tr key={row}>
            {TABLE_COLUMNS.map((column) => <td key={column}><span className={table.placeholder} /></td>)}
          </tr>
        ))}
      </ApplicationTable>
      <ul className={table.cards} aria-hidden="true">
        {rows.map((row) => (
          <li key={row}>
            <dl className={table.facts}>
              {TABLE_COLUMNS.slice(0, -1).map((column) => (
                <div key={column}>
                  <dt>{column}</dt>
                  <dd><span className={table.placeholder} /></dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
    </div>
  );
}

type ReviewApplication = NonNullable<Awaited<ReturnType<typeof loadReviewApplications>>>[number];

/** The pending-application queue for one page. `applications` may hold one extra row to signal a next page. */
export function ApplicationQueue({ applications, currentPage, decision }: {
  applications: ReadonlyArray<ReviewApplication>;
  currentPage: number;
  decision?: "pending" | "approved" | "rejected";
}) {
  const visibleApplications = applications.slice(0, PAGE_SIZE);
  return (
    <>
      {(decision === "approved" || decision === "rejected") && (
        <Notice tone="success" role="status">Application {decision}.</Notice>
      )}
      {visibleApplications.length === 0 ? (
        <section aria-label="Application queue" className={panel.panel}>
          <div className={panel.panelBody}>
            <EmptyState icon="inbox">
              {currentPage === 1
                ? <><h2>No applications are waiting for review.</h2>
                  <p>New student and professor applications will appear here when they are submitted.</p></>
                : <p>No pending applications on this page.</p>}
            </EmptyState>
          </div>
        </section>
      ) : (
        <>
          <ApplicationTable>
            {visibleApplications.map((item) => (
              <tr key={item.id}>
                <td className={table.primaryCell}>{item.full_name}</td>
                <td className={table.muted}>{item.email}</td>
                <td className={styles.role}><RoleChip role={item.requested_role} /></td>
                <td><time dateTime={item.created_at}>{new Date(item.created_at).toLocaleDateString()}</time></td>
                <td><OpenApplicationLink id={item.id} applicant={item.full_name} /></td>
              </tr>
            ))}
          </ApplicationTable>
          <ul className={table.cards} aria-label="Pending applications" role="list">
            {visibleApplications.map((item) => (
              <li key={item.id}>
                <dl className={table.facts}>
                  <div><dt>Name</dt><dd>{item.full_name}</dd></div>
                  <div><dt>Email</dt><dd>{item.email}</dd></div>
                  <div><dt>Requested role</dt><dd className={styles.role}><RoleChip role={item.requested_role} /></dd></div>
                  <div>
                    <dt>Submitted</dt>
                    <dd><time dateTime={item.created_at}>{new Date(item.created_at).toLocaleDateString()}</time></dd>
                  </div>
                </dl>
                <OpenApplicationLink id={item.id} applicant={item.full_name} />
              </li>
            ))}
          </ul>
        </>
      )}
      {(currentPage > 1 || applications.length > PAGE_SIZE) && (
        <nav className={styles.pagination} aria-label="Application pages">
          {currentPage > 1 && <Link data-phase-one-action="secondary" href={`?page=${currentPage - 1}`}>Previous page</Link>}
          {applications.length > PAGE_SIZE && <Link data-phase-one-action="secondary" href={`?page=${currentPage + 1}`}>Next page</Link>}
        </nav>
      )}
    </>
  );
}

export function ApplicationsUnavailable() {
  return (
    <section aria-label="Application queue" className={panel.panel}>
      <div className={panel.panelBody}>
        <EmptyState icon="info" tone="danger">
          <p role="alert">Applications could not be loaded.</p>
          <div data-phase-one-action="secondary"><RetryButton /></div>
        </EmptyState>
      </div>
    </section>
  );
}

function OpenApplicationLink({ id, applicant }: { id: string; applicant: string }) {
  return (
    <Link data-phase-one-action="secondary" href={`/admin/applications/${id}`} aria-label={`Open application for ${applicant}`}>
      Open application
    </Link>
  );
}

function RoleChip({ role }: { role: string }) {
  return <StatusChip tone={role === "professor" ? "progress" : "neutral"}>{role}</StatusChip>;
}
