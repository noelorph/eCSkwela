import { readCourseImport } from "@/src/lib/processing/course-import";
import { importStatusResponse } from "../response";

export async function GET(_request: Request, context: RouteContext<"/api/authoring/jobs/[jobId]">): Promise<Response> {
  return importStatusResponse(await readCourseImport((await context.params).jobId));
}
