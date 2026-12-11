import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { z } from "zod";
import { PATHS } from "@/src/config/paths";
import { loadReviewApplications } from "@/src/features/accounts/applications/review/queries/load-review-applications.server";
import { readAdministratorAccess } from "@/src/features/accounts/applications/review/queries/read-administrator-access.server";
import { PageHeader } from "@/src/components/ui/page-header";
import { ApplicationQueue, ApplicationsLoading, ApplicationsUnavailable, PAGE_SIZE } from "@/src/features/accounts/applications/review/components/application-queue";

export const metadata = { title: "Pending applications" };

export default function ApplicationsPage({ searchParams }: PageProps<"/admin/applications">) {
  return (
    <>
      <PageHeader title="Pending applications" description="Review requests for student and professor access." />
      <Suspense fallback={<ApplicationsLoading />}>
        <ApplicationList query={searchParams} />
      </Suspense>
    </>
  );
}

async function ApplicationList({ query }: { query: PageProps<"/admin/applications">["searchParams"] }) {
  await connection();
  const current = await readAdministratorAccess();
  if (current.status === "sign-in-required") redirect(`${PATHS.AUTH.SIGN_IN}?session=${current.reason}`);
  if (current.status === "denied") {
    if (current.reason === "provider-unavailable") return <ApplicationsUnavailable />;
    redirect(PATHS.ACCOUNT.RESTRICTED);
  }

  const { page, decided } = await query;
  const parsedPage = typeof page === "string" && /^\d{1,7}$/.test(page) ? Number(page) : 1;
  const currentPage = Math.max(1, parsedPage);
  const decidedId = z.uuid().safeParse(decided);
  let decision: { id: string; status: "approved" | "rejected" } | undefined;
  let applications: Awaited<ReturnType<typeof loadReviewApplications>>;
  try {
    applications = await loadReviewApplications(current.access, { offset: (currentPage - 1) * PAGE_SIZE });
    if (applications && decidedId.success) {
      const recorded = await loadReviewApplications(current.access, { applicationId: decidedId.data });
      if (!recorded) applications = null;
      const status = recorded?.[0]?.status;
      if (status === "approved" || status === "rejected") decision = { id: decidedId.data, status };
    }
  } catch {
    return <ApplicationsUnavailable />;
  }
  if (!applications) redirect(PATHS.ACCOUNT.RESTRICTED);

  return <ApplicationQueue applications={applications} currentPage={currentPage} decision={decision} />;
}
