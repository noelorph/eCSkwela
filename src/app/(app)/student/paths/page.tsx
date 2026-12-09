import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { AccessUnavailable } from "@/src/features/accounts/access/components/access-unavailable";
import { Link } from "@/src/components/ui/navigation-link";
import { PageFallback } from "@/src/components/ui/page-fallback";
import { PageHeader } from "@/src/components/ui/page-header";
import panel from "@/src/components/ui/panel.module.css";
import text from "@/src/components/ui/text.module.css";
import { PATHS } from "@/src/config/paths";
import { readPathWorkspaceIndex } from "@/src/features/recommendations/paths/path-workspace.server";

export const metadata = { title: "Learning paths" };

export default function Page() {
  return <Suspense fallback={<PageFallback status="Loading learning paths" />}><PathIndex /></Suspense>;
}

async function PathIndex() {
  await connection();
  const result = await readPathWorkspaceIndex();
  if (result.status === "unavailable") return <AccessUnavailable />;
  if (result.status !== "ready") notFound();
  const { saved } = result.value;
  return (
    <>
      <PageHeader title="Learning paths" />
      <section className={panel.panel} aria-labelledby="saved-paths-heading">
        <div className={panel.panelHeader}><h2 id="saved-paths-heading">Saved paths</h2></div>
        <div className={panel.panelBody}>
          {saved.length > 0 ? (
            <ul>{saved.map((path) => (
              <li key={path.id}><Link className={text.textLink} href={PATHS.STUDENT.PATH(path.id)}>{path.title}</Link></li>
            ))}</ul>
          ) : <p>No saved paths yet.</p>}
        </div>
      </section>
    </>
  );
}
