import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { AccessUnavailable } from "@/src/features/accounts/access/components/access-unavailable";
import { PageFallback } from "@/src/components/ui/page-fallback";
import { PageHeader } from "@/src/components/ui/page-header";
import { PATHS } from "@/src/config/paths";
import { readPathWorkspaceIndex } from "@/src/features/recommendations/paths/path-workspace.server";
import { PathWorkspacePage } from "@/src/features/recommendations/paths/path-workspace-page";
import { StartPathConversation } from "@/src/features/recommendations/paths/start-path-conversation";

export const metadata = { title: "AI recommendations" };

export default function Page({ searchParams }: PageProps<"/student/recommendations">) {
  return <Suspense fallback={<PageFallback status="Loading AI recommendations" />}><Recommendations searchParams={searchParams} /></Suspense>;
}

async function Recommendations({ searchParams }: Pick<PageProps<"/student/recommendations">, "searchParams">) {
  await connection();
  const result = await readPathWorkspaceIndex();
  if (result.status === "unavailable") return <AccessUnavailable />;
  if (result.status !== "ready") notFound();
  const { latestPreview } = result.value;
  if (latestPreview && (await searchParams).view !== "new") {
    return <PathWorkspacePage pathId={latestPreview.id} recommendations workspaceHref={PATHS.STUDENT.RECOMMENDATIONS} />;
  }

  return (
    <>
      <PageHeader title="AI recommendations"
        description="Describe what you want to learn. Recommendations use your saved profile, diagnostic results, and course progress." />
      <StartPathConversation />
    </>
  );
}
