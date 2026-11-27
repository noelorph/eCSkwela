import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { z } from "zod";
import { PATHS } from "@/src/config/paths";
import { loadReviewApplication } from "@/src/features/accounts/applications/review/queries/load-review-application.server";
import { readAdministratorAccess } from "@/src/features/accounts/applications/review/queries/read-administrator-access.server";
import { PageHeader } from "@/src/components/ui/page-header";
import styles from "@/src/features/accounts/applications/review/components/application-review.module.css";
import { ApplicationLoading, ApplicationRecord, ApplicationUnavailable } from "@/src/features/accounts/applications/review/components/application-record";

type Params = PageProps<"/admin/applications/[applicationId]">["params"];

export const metadata = { title: "Review application" };

export default function ApplicationPage({ params }: { params: Params }) {
  return (
    <div className={styles.detail}>
      <PageHeader title="Review application" description="Confirm the applicant’s details before recording a decision." />
      <Suspense fallback={<ApplicationLoading />}>
        <ApplicationDetail params={params} />
      </Suspense>
    </div>
  );
}

async function ApplicationDetail({ params }: { params: Params }) {
  await connection();
  const id = z.uuid().safeParse((await params).applicationId);
  if (!id.success) notFound();
  const current = await readAdministratorAccess();
  if (current.status === "sign-in-required") redirect(`${PATHS.AUTH.SIGN_IN}?session=${current.reason}`);
  if (current.status === "denied") {
    if (current.reason === "provider-unavailable") return <ApplicationUnavailable />;
    redirect(PATHS.ACCOUNT.RESTRICTED);
  }

  let review: Awaited<ReturnType<typeof loadReviewApplication>>;
  try {
    review = await loadReviewApplication(current.access, id.data);
  } catch {
    return <ApplicationUnavailable />;
  }
  if (review.status === "denied") redirect(PATHS.ACCOUNT.RESTRICTED);
  if (review.status === "missing") notFound();
  return <ApplicationRecord application={review.application} rejectionReason={review.rejectionReason} />;
}
