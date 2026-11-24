import { RetryButton } from "@/src/components/ui/retry-button";
import { PageTitle } from "@/src/components/ui/page-title";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { z } from "zod";
import { loadReviewApplication, readAdministratorAccess } from "@/src/lib/accounts/applications";
import "@/src/styles/phase-one.css";
import styles from "../application-review.module.css";
import { DecisionDialog } from "./decision-dialog";

type Params = PageProps<"/admin/applications/[applicationId]">["params"];

export const metadata = { title: "Review application" };

const STATUS_LABELS = { pending: "Pending review", approved: "Approved", rejected: "Rejected" };

export default function ApplicationPage({ params }: { params: Params }) {
  return (
    <main className="phase-one-page">
      <div className={styles.detail}>
        <div className="phase-one-heading">
          <PageTitle>Review application</PageTitle>
          <p>Confirm the applicant’s details before recording a decision.</p>
        </div>
        <Suspense fallback={<ApplicationLoading />}>
          <ApplicationDetail params={params} />
        </Suspense>
      </div>
    </main>
  );
}

function ApplicationLoading() {
  return (
    <div className={styles.loading}>
      <p role="status">Loading application…</p>
      <div className={styles.record} aria-hidden="true">
        <span className={styles.placeholder} />
        <dl className={styles.facts}>
          {["Email", "Requested role", "Submitted"].map((field) => (
            <div key={field}><dt>{field}</dt><dd><span className={styles.placeholder} /></dd></div>
          ))}
        </dl>
      </div>
    </div>
  );
}

async function ApplicationDetail({ params }: { params: Params }) {
  await connection();
  const id = z.uuid().safeParse((await params).applicationId);
  if (!id.success) notFound();
  const current = await readAdministratorAccess();
  if (current.status === "sign-in-required") redirect(`/sign-in?session=${current.reason}`);
  if (current.status === "denied") {
    if (current.reason === "provider-unavailable") return <ApplicationUnavailable />;
    redirect("/restricted");
  }

  let review: Awaited<ReturnType<typeof loadReviewApplication>>;
  try {
    review = await loadReviewApplication(current.access, id.data);
  } catch {
    return <ApplicationUnavailable />;
  }
  if (review.status === "denied") redirect("/restricted");
  if (review.status === "missing") notFound();
  const { application, rejectionReason } = review;

  return (
    <>
      <article className={styles.record} aria-labelledby={`applicant-${application.id}`}>
        <div className={styles.recordHeading}>
          <h2 id={`applicant-${application.id}`}>{application.full_name}</h2>
          <dl>
            <dt className="sr-only">Status</dt>
            <dd className={styles.badge} data-status={application.status}>{STATUS_LABELS[application.status]}</dd>
          </dl>
        </div>
        <dl className={styles.facts}>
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

function ApplicationUnavailable() {
  return <>
    <div className={styles.message}>
      <p role="alert">Application details could not be loaded.</p>
      <div data-phase-one-action="secondary"><RetryButton /></div>
    </div>
    <ReturnLink />
  </>;
}

function ReturnLink() {
  return <Link className={styles.returnLink} href="/admin/applications">Return to pending applications</Link>;
}
