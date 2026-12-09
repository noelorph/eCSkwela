import { PathWorkspacePage } from "@/src/features/recommendations/paths/path-workspace-page";

export const metadata = { title: "AI recommendations" };

export default function Page({ params }: PageProps<"/student/recommendations/[pathId]">) {
  return <PathWorkspacePage pathId={params.then(({ pathId }) => pathId)} recommendations />;
}
