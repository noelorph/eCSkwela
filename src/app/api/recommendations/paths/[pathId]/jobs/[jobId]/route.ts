import { readRecommendationJob } from "@/src/features/recommendations/paths/path-workspace.server";

export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/recommendations/paths/[pathId]/jobs/[jobId]">,
): Promise<Response> {
  const { pathId, jobId } = await params;
  const result = await readRecommendationJob(pathId, jobId);
  const status = result.status === "access_denied" ? 403
    : result.status === "not_found" ? 404
      : result.status === "unavailable" ? 503 : 200;
  return Response.json({ status: result.status, message: result.message }, {
    status, headers: { "Cache-Control": "private, no-store" },
  });
}
