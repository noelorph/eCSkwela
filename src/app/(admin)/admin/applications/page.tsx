import { RetryButton } from "@/src/components/ui/retry-button";
import { PageTitle } from "@/src/components/ui/page-title";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { z } from "zod";
import { loadReviewApplications } from "@/src/lib/accounts/applications";

export const metadata = { title: "Pending applications" };

export default function ApplicationsPage({ searchParams }: PageProps<"/admin/applications">) {
  return (
    <main className="account-surface account-surface-wide">
      <PageTitle>Pending applications</PageTitle>
      <Suspense fallback={<ApplicationsLoading />}>
        <ApplicationList query={searchParams} />
      </Suspense>
    </main>
  );
}

function ApplicationsLoading() {
  return (
    <div>
      <p role="status">Loading applications…</p>
      <ul className="grid gap-3" aria-hidden="true">
        {Array.from({ length: 5 }, (_, index) => (
          <li key={index} className="rounded-md border border-slate-300 p-3">
            Name · Email · Requested role · Submitted
          </li>
        ))}
      </ul>
    </div>
  );
}

async function ApplicationList({ query }: { query: PageProps<"/admin/applications">["searchParams"] }) {
  await connection();
  const { page, decided } = await query;
  const parsedPage = typeof page === "string" && /^\d{1,7}$/.test(page) ? Number(page) : 1;
  const currentPage = Math.max(1, parsedPage);
  const decidedId = z.uuid().safeParse(decided);
  let decision: "pending" | "approved" | "rejected" | undefined;
  let applications: Awaited<ReturnType<typeof loadReviewApplications>>;
  try {
    applications = await loadReviewApplications({ offset: (currentPage - 1) * 50 });
    if (applications && decidedId.success) {
      const recorded = await loadReviewApplications({ applicationId: decidedId.data });
      decision = recorded?.[0]?.status;
    }
  } catch {
    return (
      <>
        <p role="alert">Applications could not be loaded.</p>
        <RetryButton />
      </>
    );
  }
  if (!applications) redirect("/restricted");

  return (
    <>
      {(decision === "approved" || decision === "rejected") && <p role="status">Application {decision}.</p>}
      {applications.length === 0 ? (
        currentPage === 1
          ? <><h2>No applications are waiting for review.</h2>
            <p>New student and professor applications will appear here when they are submitted.</p></>
          : <p>No pending applications on this page.</p>
      ) : (
        <>
        <div className="application-review-table">
          <table>
            <caption>Applications awaiting review</caption>
            <thead><tr><th scope="col">Name</th><th scope="col">Email</th>
              <th scope="col">Requested role</th><th scope="col">Submitted</th><th scope="col">Action</th></tr></thead>
            <tbody>
              {applications.slice(0, 50).map((item) => (
                <tr key={item.id}>
                  <td>{item.full_name}</td>
                  <td>{item.email}</td>
                  <td>{item.requested_role}</td>
                  <td><time dateTime={item.created_at}>{new Date(item.created_at).toLocaleDateString()}</time></td>
                  <td><Link href={`/admin/applications/${item.id}`} aria-label={`Open application for ${item.full_name}`}>Open application</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ul className="application-review-cards" aria-label="Pending applications">
          {applications.slice(0, 50).map((item) => (
            <li key={item.id}>
              <dl>
                <dt>Name</dt><dd>{item.full_name}</dd>
                <dt>Email</dt><dd>{item.email}</dd>
                <dt>Requested role</dt><dd>{item.requested_role}</dd>
                <dt>Submitted</dt><dd><time dateTime={item.created_at}>{new Date(item.created_at).toLocaleDateString()}</time></dd>
              </dl>
              <Link href={`/admin/applications/${item.id}`} aria-label={`Open application for ${item.full_name}`}>
                Open application
              </Link>
            </li>
          ))}
        </ul>
        </>
      )}
      <nav aria-label="Application pages">
        {currentPage > 1 && <Link href={`?page=${currentPage - 1}`}>Previous page</Link>}
        {applications.length > 50 && <Link href={`?page=${currentPage + 1}`}>Next page</Link>}
      </nav>
    </>
  );
}
