import { PathWorkspacePage } from "@/src/features/recommendations/paths/path-workspace-page";

export const metadata = { title: "Learning path" };

export default function Page({ params }: PageProps<"/student/paths/[pathId]">) {
  return <PathWorkspacePage pathId={params.then(({ pathId }) => pathId)} />;
}
