import { Link } from "@/src/components/ui/navigation-link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { PATHS, ROLE_HOME } from "@/src/config/paths";
import { AccessUnavailable } from "@/src/features/accounts/access/components/access-unavailable";
import { EmptyState } from "@/src/components/ui/empty-state";
import { Icon } from "@/src/components/ui/icon";
import { LoadingSpinner } from "@/src/components/ui/loading-spinner";
import { PageHeader } from "@/src/components/ui/page-header";
import panel from "@/src/components/ui/panel.module.css";
import { readCurrentAccess } from "@/src/features/accounts/access/queries/read-current-access.server";

export const metadata = { title: "Administrator home" };

export default function AdminHomePage() {
  return (
    <Suspense fallback={<LoadingSpinner status="Checking account access" fill />}>
      <AdminHome />
    </Suspense>
  );
}

// Same access flow as the former shared RoleHome: redirect anyone who is not an administrator.
async function AdminHome() {
  await connection();
  const result = await readCurrentAccess();
  if (result.status === "sign-in-required") redirect(`${PATHS.AUTH.SIGN_IN}?session=${result.reason}`);
  if (result.status === "denied" && result.reason === "provider-unavailable") return <AccessUnavailable />;
  if (result.status !== "granted") redirect(PATHS.ACCOUNT.RESTRICTED);
  if (result.access.role !== "admin") redirect(ROLE_HOME[result.access.role]);

  return (
    <>
      <PageHeader title="Administrator home" description="Review pending student and professor applications." />
      <section aria-labelledby="admin-review-heading" className={panel.panel}>
        <div className={panel.panelBody}>
          <EmptyState icon="inbox">
            <h2 id="admin-review-heading">Account applications</h2>
            <p>Approve or reject requests for student and professor access. Applicants see the reason you record.</p>
            <Link data-phase-one-action="primary" href={PATHS.ADMIN.APPLICATIONS}>
              Review applications<Icon name="arrow" size={16} />
            </Link>
          </EmptyState>
        </div>
      </section>
    </>
  );
}
