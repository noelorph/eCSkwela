import { RetryButton } from "@/src/components/ui/retry-button";
import { PageTitle } from "@/src/components/ui/page-title";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { z } from "zod";
import { loadReviewApplication } from "@/src/lib/accounts/applications";
import { DecisionDialog } from "./decision-dialog";

type Params = PageProps<"/admin/applications/[applicationId]">["params"];

export const metadata = { title: "Review application" };

export default function ApplicationPage({ params }: { params: Params }) {
  return (
    <main className="account-surface">
      <PageTitle>Review application</PageTitle>
      <Suspense fallback={<p role="status">Loading application…</p>}>
        <ApplicationDetail params={params} />
      </Suspense>
    </main>
  );
}

async function ApplicationDetail({ params }: { params: Params }) {
  await connection();
  const id = z.uuid().safeParse((await params).applicationId);
  if (!id.success) notFound();
  let review: Awaited<ReturnType<typeof loadReviewApplication>>;
  try {
    review = await loadReviewApplication(id.data);
  } catch {
    return <>
      <p role="alert">Application details could not be loaded.</p>
      <RetryButton />
      <Link href="/admin/applications">Return to pending applications</Link>
    </>;
  }
  if (review.status === "denied") redirect("/restricted");
  if (review.status === "missing") notFound();
  const { application, rejectionReason } = review;

  return (
    <>
      <dl>
        <dt>Name</dt><dd>{application.full_name}</dd>
        <dt>Email</dt><dd>{application.email}</dd>
        <dt>Requested role</dt><dd>{application.requested_role}</dd>
        <dt>Submitted</dt><dd><time dateTime={application.created_at}>
          {new Date(application.created_at).toLocaleDateString()}</time></dd>
        <dt>Status</dt><dd>{application.status}</dd>
        {application.status === "rejected" && <>
          <dt>Rejection reason</dt><dd>{rejectionReason ?? "No applicant-facing reason was recorded."}</dd>
        </>}
      </dl>
      {application.status === "pending" ? <div className="application-review-actions">
        <DecisionDialog id={application.id} applicant={application.full_name} role={application.requested_role} />
      </div>
        : <p role="status">This application was already decided. No changes were made.</p>}
      <Link href="/admin/applications">Return to pending applications</Link>
    </>
  );
}
