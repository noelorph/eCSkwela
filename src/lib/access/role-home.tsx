import { PageTitle } from "@/src/components/ui/page-title";
import "server-only";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import "@/src/styles/phase-one.css";
import { AccessUnavailable } from "@/src/components/account/access-unavailable";
import { readCurrentAccess } from "./require-current-access";

const roleNames = { student: "Student", professor: "Professor", admin: "Administrator" };
type Role = keyof typeof roleNames;

export function RoleHome({ role }: { role: Role }) {
  return (
    <main className="phase-one-page">
      <div className="phase-one-panel">
        <Suspense fallback={<p className="phase-one-notice" role="status">Checking account access…</p>}>
          <RoleContent role={role} />
        </Suspense>
      </div>
    </main>
  );
}

async function RoleContent({ role }: { role: Role }) {
  await connection();
  const result = await readCurrentAccess();
  if (result.status === "sign-in-required") redirect(`/sign-in?session=${result.reason}`);
  if (result.status === "denied" && result.reason === "provider-unavailable") return <AccessUnavailable />;
  if (result.status !== "granted") redirect("/restricted");
  const { access } = result;
  if (access.role !== role) redirect(`/${access.role}`);

  return (
    <>
      <div className="phase-one-heading">
        <PageTitle>{`${roleNames[role]} home`}</PageTitle>
        {role === "admin" && <p>Review pending student and professor applications.</p>}
      </div>
      {role !== "admin" && <p className="phase-one-notice" data-tone="success" role="status">Your application is approved.</p>}
      {role === "admin" && <div className="phase-one-actions">
        <Link data-phase-one-action="primary" href="/admin/applications">Review applications</Link>
      </div>}
    </>
  );
}
