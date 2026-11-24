import { RetryButton } from "@/src/components/ui/retry-button";
import { PageTitle } from "@/src/components/ui/page-title";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { z } from "zod";
import { loadReviewApplications, readAdministratorAccess } from "@/src/lib/accounts/applications";
import "@/src/styles/phase-one.css";
import styles from "./application-review.module.css";

export const metadata = { title: "Pending applications" };

const PAGE_SIZE = 50;
const TABLE_COLUMNS = ["Name", "Email", "Requested role", "Submitted", "Action"];

export default function ApplicationsPage({ searchParams }: PageProps<"/admin/applications">) {
  return (
    <main className="phase-one-page">
      <div className={styles.queue}>
        <div className="phase-one-heading">
          <PageTitle>Pending applications</PageTitle>
          <p>Review requests for student and professor access.</p>
        </div>
        <Suspense fallback={<ApplicationsLoading />}>
          <ApplicationList query={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

function ApplicationTable({ children, loading }: { children: ReactNode; loading?: boolean }) {
  return (
    <div className={styles.table} aria-hidden={loading}>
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

function ApplicationsLoading() {
  const rows = Array.from({ length: 5 }, (_, index) => index);
  return (
    <div className={styles.loading}>
      <p role="status">Loading applications…</p>
      <ApplicationTable loading>
        {rows.map((row) => (
          <tr key={row}>
            {TABLE_COLUMNS.map((column) => <td key={column}><span className={styles.placeholder} /></td>)}
          </tr>
        ))}
      </ApplicationTable>
      <ul className={styles.cards} aria-hidden="true">
        {rows.map((row) => (
          <li key={row}>
            <dl className={styles.facts}>
              {TABLE_COLUMNS.slice(0, -1).map((column) => (
                <div key={column}>
                  <dt>{column}</dt>
                  <dd><span className={styles.placeholder} /></dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
    </div>
  );
}

async function ApplicationList({ query }: { query: PageProps<"/admin/applications">["searchParams"] }) {
  await connection();
  const current = await readAdministratorAccess();
  if (current.status === "sign-in-required") redirect(`/sign-in?session=${current.reason}`);
  if (current.status === "denied") {
    if (current.reason === "provider-unavailable") return <ApplicationsUnavailable />;
    redirect("/restricted");
  }

  const { page, decided } = await query;
  const parsedPage = typeof page === "string" && /^\d{1,7}$/.test(page) ? Number(page) : 1;
  const currentPage = Math.max(1, parsedPage);
  const decidedId = z.uuid().safeParse(decided);
  let decision: "pending" | "approved" | "rejected" | undefined;
  let applications: Awaited<ReturnType<typeof loadReviewApplications>>;
  try {
    applications = await loadReviewApplications(current.access, { offset: (currentPage - 1) * PAGE_SIZE });
    if (applications && decidedId.success) {
      const recorded = await loadReviewApplications(current.access, { applicationId: decidedId.data });
      if (recorded) decision = recorded[0]?.status;
      else applications = null;
    }
  } catch {
    return <ApplicationsUnavailable />;
  }
  if (!applications) redirect("/restricted");

  const visibleApplications = applications.slice(0, PAGE_SIZE);
  return (
    <>
      {(decision === "approved" || decision === "rejected") && (
        <p className={styles.success} role="status">Application {decision}.</p>
      )}
      {visibleApplications.length === 0 ? (
        <div className={styles.message}>
          {currentPage === 1
            ? <><h2>No applications are waiting for review.</h2>
              <p>New student and professor applications will appear here when they are submitted.</p></>
            : <p>No pending applications on this page.</p>}
        </div>
      ) : (
        <>
          <ApplicationTable>
            {visibleApplications.map((item) => (
              <tr key={item.id}>
                <td>{item.full_name}</td>
                <td>{item.email}</td>
                <td className={styles.role}>{item.requested_role}</td>
                <td><time dateTime={item.created_at}>{new Date(item.created_at).toLocaleDateString()}</time></td>
                <td><OpenApplicationLink id={item.id} applicant={item.full_name} /></td>
              </tr>
            ))}
          </ApplicationTable>
          <ul className={styles.cards} aria-label="Pending applications" role="list">
            {visibleApplications.map((item) => (
              <li key={item.id}>
                <dl className={styles.facts}>
                  <div><dt>Name</dt><dd>{item.full_name}</dd></div>
                  <div><dt>Email</dt><dd>{item.email}</dd></div>
                  <div><dt>Requested role</dt><dd className={styles.role}>{item.requested_role}</dd></div>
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

function ApplicationsUnavailable() {
  return <div className={styles.message}>
    <p role="alert">Applications could not be loaded.</p>
    <div data-phase-one-action="secondary"><RetryButton /></div>
  </div>;
}

function OpenApplicationLink({ id, applicant }: { id: string; applicant: string }) {
  return (
    <Link data-phase-one-action="secondary" href={`/admin/applications/${id}`} aria-label={`Open application for ${applicant}`}>
      Open application
    </Link>
  );
}
