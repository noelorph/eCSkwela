import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { AccessUnavailable } from "@/src/features/accounts/access/components/access-unavailable";
import { ButtonLink } from "@/src/components/ui/button";
import { PageFallback } from "@/src/components/ui/page-fallback";
import { PageHeader } from "@/src/components/ui/page-header";
import { PATHS } from "@/src/config/paths";
import { PathWorkspaceView } from "./path-workspace-view";
import { readPathWorkspace } from "./path-workspace.server";

type WorkspacePageProps = { pathId: Promise<string> | string; recommendations?: boolean; workspaceHref?: string };

export function PathWorkspacePage(props: WorkspacePageProps) {
  return <Suspense fallback={<PageFallback status="Loading learning path" />}><LearningPath {...props} /></Suspense>;
}

async function LearningPath({ pathId, recommendations = false, workspaceHref }: WorkspacePageProps) {
  await connection();
  const result = await readPathWorkspace(await pathId);
  if (result.status === "unavailable") return <AccessUnavailable />;
  if (result.status !== "ready") notFound();
  const canonicalHref = (recommendations ? PATHS.STUDENT.RECOMMENDATION : PATHS.STUDENT.PATH)(result.value.id);
  return (
    <>
      <PageHeader title={recommendations ? "AI recommendations" : "Learning path"} actions={<>
        <ButtonLink href={PATHS.STUDENT.PATHS}>Saved paths</ButtonLink>
        <ButtonLink href={`${PATHS.STUDENT.RECOMMENDATIONS}?view=new`}>New path</ButtonLink>
      </>} />
      <PathWorkspaceView key={result.value.id} workspace={result.value} workspaceHref={workspaceHref ?? canonicalHref} />
    </>
  );
}
