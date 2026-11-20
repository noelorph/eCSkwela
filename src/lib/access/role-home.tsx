import { PageTitle } from "@/src/components/ui/page-title";
import "server-only";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { readCurrentAccess } from "./require-current-access";

const roleNames = { student: "Student", professor: "Professor", admin: "Administrator" };

export async function RoleHome({ role }: { role: keyof typeof roleNames }) {
  await connection();
  const result = await readCurrentAccess();
  if (result.status === "sign-in-required") redirect(`/sign-in?session=${result.reason}`);
  if (result.status !== "granted") redirect("/restricted");
  const { access } = result;
  if (access.role !== role) redirect(`/${access.role}`);

  return (
    <main className="account-surface">
      <PageTitle>{roleNames[role]} home</PageTitle>
      {role !== "admin" && <p role="status">Your application is approved.</p>}
      {role === "admin" && <Link href="/admin/applications">Review applications</Link>}
    </main>
  );
}
