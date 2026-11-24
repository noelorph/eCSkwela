import type { CourseImport, ImportError } from "@/src/lib/processing/import-contract";
import { PRIVATE_FILE_HEADERS } from "@/src/lib/source-files/responses";

const errorStatus = {
  AUTHENTICATION_REQUIRED: 401,
  PERMISSION_DENIED: 403,
  INVALID_INPUT: 400,
  STALE_REVISION: 409,
  UNAVAILABLE: 503,
};

export function importStatusResponse(result: CourseImport | ImportError | null): Response {
  return Response.json(result, {
    status: result && "status" in result ? errorStatus[result.code] : 200,
    headers: PRIVATE_FILE_HEADERS,
  });
}
