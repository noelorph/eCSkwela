import { importApiErrorSchema } from "../schemas/import-api-response.schema";

export type ImportRequestError = { message: string; request_id?: string };

export function readImportRequestError(body: unknown, fallback: ImportRequestError): ImportRequestError {
  const parsed = importApiErrorSchema.safeParse(body);
  if (!parsed.success) return fallback;
  return {
    message: parsed.data.field_errors?.file ?? parsed.data.message,
    request_id: parsed.data.request_id,
  };
}
