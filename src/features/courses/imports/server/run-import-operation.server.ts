import "server-only";

import type { ZodType } from "zod";
import { readCurrentAccess } from "@/src/features/accounts/access/queries/read-current-access.server";
import type { CurrentAccess } from "@/src/features/accounts/access/queries/read-current-access.server";
import { actionFailure } from "@/src/features/courses/shared/mutations/course-mutation.server";
import type { ImportError } from "@/src/infrastructure/processing/import-contract";

export function unavailableImport(): ImportError {
  return actionFailure("UNAVAILABLE", "The import operation could not be confirmed. Reload to check your saved work.");
}

export function importFailure(code: string | undefined): ImportError {
  switch (code) {
    case "42501":
      return actionFailure("PERMISSION_DENIED", "This import is unavailable to this account.");
    case "PT429":
      return actionFailure("QUEUE_FULL", "The extraction queue is full. Try again after a current import finishes.");
    case "PT409":
    case "55000":
      return actionFailure("STALE_REVISION", "Reload the draft and import review before trying again.");
    case "22023":
    case "23514":
      return actionFailure("INVALID_INPUT", "Check the import fields and keep the reviewed text within 100,000 characters.");
    default:
      return unavailableImport();
  }
}

export async function runImportOperation<Input, Output>(
  input: unknown,
  schema: ZodType<Input>,
  operation: (client: CurrentAccess["client"], input: Input, userId: string) => Promise<Output | ImportError>,
): Promise<Output | ImportError> {
  try {
    const current = await readCurrentAccess();
    if (current.status === "denied" && current.reason === "provider-unavailable") return unavailableImport();
    if (current.status !== "granted") {
      return actionFailure("AUTHENTICATION_REQUIRED", "Sign in with an approved professor account.");
    }
    const { client, userId, role } = current.access;
    if (role !== "professor") return importFailure("42501");
    const value = schema.safeParse(input);
    if (!value.success) return importFailure("22023");
    return await operation(client, value.data, userId);
  } catch {
    return unavailableImport();
  }
}
