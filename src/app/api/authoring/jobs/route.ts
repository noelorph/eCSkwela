import { readLatestCourseImportStatus } from "@/src/lib/processing/course-import";
import { importStatusResponse } from "./response";

export async function GET(request: Request): Promise<Response> {
  const draftId = new URL(request.url).searchParams.get("draftId") ?? "";
  return importStatusResponse(await readLatestCourseImportStatus(draftId));
}
