import { importApiErrorSchema } from "../schemas/import-api-response.schema";
import type { ImportError } from "@/src/infrastructure/processing/import-contract";

export type ImportRequestError = { message: string; fileError?: string; request_id?: string; code?: ImportError["code"] };

export function readImportRequestError(body: unknown, fallback: ImportRequestError): ImportRequestError {
  const parsed = importApiErrorSchema.safeParse(body);
  if (!parsed.success) return fallback;
  const fileError = parsed.data.field_errors?.file;
  return {
    message: parsed.data.message,
    ...(fileError && { fileError }),
    request_id: parsed.data.request_id,
  };
}
