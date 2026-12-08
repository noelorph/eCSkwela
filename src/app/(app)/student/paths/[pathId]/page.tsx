import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { AccessUnavailable } from "@/src/features/accounts/access/components/access-unavailable";
import { ButtonLink } from "@/src/components/ui/button";
import { PageFallback } from "@/src/components/ui/page-fallback";
import { PageHeader } from "@/src/components/ui/page-header";
import { PATHS } from "@/src/config/paths";
import { NewPathButton } from "@/src/features/recommendations/paths/new-path-button";
import { PathWorkspaceView } from "@/src/features/recommendations/paths/path-workspace-view";
import { readPathWorkspace } from "@/src/features/recommendations/paths/path-workspace.server";

export const metadata = { title: "Learning path" };

export default function Page({ params }: PageProps<"/student/paths/[pathId]">) {
  return <Suspense fallback={<PageFallback status="Loading learning path" />}><LearningPath params={params} /></Suspense>;
}

async function LearningPath({ params }: Pick<PageProps<"/student/paths/[pathId]">, "params">) {
  await connection();
  const result = await readPathWorkspace((await params).pathId);
  if (result.status === "unavailable") return <AccessUnavailable />;
  if (result.status !== "ready") notFound();
  return (
    <>
      <PageHeader title="Learning path" actions={<>
        <ButtonLink href={PATHS.STUDENT.PATHS}>Saved paths</ButtonLink>
        <NewPathButton key={result.value.id} />
      </>} />
      <PathWorkspaceView key={result.value.id} workspace={result.value} />
    </>
  );
}
