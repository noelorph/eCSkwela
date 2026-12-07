import "server-only";

import { z } from "zod";
import { readCurrentAccess } from "@/src/features/accounts/access/queries/read-current-access.server";
import type { CourseRole, CourseClient } from "@/src/features/accounts/access/queries/read-course-access.server";
import type { DatabaseResponse } from "../queries/course-reads.server";
import type { CourseActionState } from "../types/action-state";

const savedId = z.union([
  z.object({ id: z.uuid() }),
  z.tuple([z.object({ id: z.uuid() })]).transform(([row]) => row),
]);

export function readSavedId(data: unknown): string | undefined {
  const parsed = savedId.safeParse(data);
  return parsed.success ? parsed.data.id : undefined;
}

type CourseActionError = Extract<CourseActionState, { status: "error" }>;

export function actionFailure(
  code: CourseActionError["code"], message: string, field_errors?: CourseActionError["field_errors"],
): CourseActionError {
  const reference = crypto.randomUUID();
  console.warn("Course operation did not complete", { reference, code });
  return { status: "error", code, message, request_id: reference, field_errors };
}

type MutationResult<Input, Data> = { status: "saved"; input: Input; data: Data } | CourseActionError;

export function unconfirmedCourseAction(
  message = "The request could not be confirmed. Reload to check your saved work.",
): CourseActionError {
  return { ...actionFailure("UNAVAILABLE", message), recovery: "reload" };
}

export async function runCourseMutation<Input, Data>(
  role: CourseRole,
  schema: z.ZodType<Input>,
  form: unknown,
  invalidMessage: string,
  conflictMessage: string,
  mutate: (client: CourseClient, input: Input) => PromiseLike<DatabaseResponse<Data>>,
  options?: {
    fieldPath?: (path: PropertyKey[]) => string;
    expectedUserId?: (input: Input) => string;
  },
): Promise<MutationResult<Input, Data>> {
  try {
    const current = await readCurrentAccess();
    if (current.status === "denied" && current.reason === "provider-unavailable") {
      return unconfirmedCourseAction();
    }
    if (current.status !== "granted") {
      return actionFailure("AUTHENTICATION_REQUIRED", "Sign in with an approved account to continue.");
    }
    if (current.access.role !== role) {
      return actionFailure("PERMISSION_DENIED", "This account cannot perform that action.");
    }
    const input = schema.safeParse(form instanceof FormData ? Object.fromEntries(form) : form);
    if (!input.success) {
      const fields = Object.fromEntries(input.error.issues
        .filter((issue) => typeof issue.path[0] === "string")
        .map((issue) => [options?.fieldPath?.(issue.path) ?? String(issue.path[0]), issue.message]));
      return actionFailure("INVALID_INPUT", invalidMessage, fields);
    }

    if (options?.expectedUserId && options.expectedUserId(input.data) !== current.access.userId) {
      return actionFailure("PERMISSION_DENIED", "Sign back in to the professor account that opened this draft, then save again.");
    }

    const { data, error } = await mutate(current.access.client, input.data);
    switch (error?.code) {
      case "42501":
        return actionFailure("PERMISSION_DENIED", "You do not have access to this record.");
      case "PT409":
        if (error.message === "The selected extraction has changed or is unavailable") {
          const message = "The selected extraction has changed. Remove the source from this lesson or choose confirmed text again.";
          return actionFailure("STALE_REVISION", message, { source_ref: message });
        }
        return actionFailure("STALE_REVISION", conflictMessage);
      case "55000":
        if (role === "professor" && error.message === "The published version is immutable") {
          return actionFailure("STALE_REVISION", conflictMessage);
        }
        if (role === "professor" && error.message === "A moderated course cannot be relisted by publication") {
          return actionFailure("PERMISSION_DENIED", "This course cannot be published while it is moderated.");
        }
        return actionFailure("INVALID_INPUT", invalidMessage);
      case "22023":
        if (error.message === "Video assessments must be authored manually." ||
            error.message === "Generated assessments are not available.") {
          return actionFailure("INVALID_INPUT", error.message);
        }
        return actionFailure("INVALID_INPUT", invalidMessage);
      case "23505":
      case "23503":
        if (error.message === "Update assessment lesson references before deleting lessons") {
          return actionFailure("INVALID_INPUT", "Update the lesson references in Assessments before deleting this lesson.");
        }
        return actionFailure("INVALID_INPUT", invalidMessage);
      case "23514":
        if (error.message === "Course prerequisites contain a cycle") {
          const message = "Choose prerequisites that do not form a cycle.";
          return actionFailure("INVALID_INPUT", message, { prerequisite_course_ids: message });
        }
        if (error.message === "Course prerequisites must reference available published courses") {
          const message = "Select available published courses as prerequisites.";
          return actionFailure("INVALID_INPUT", message, { prerequisite_course_ids: message });
        }
        return actionFailure("INVALID_INPUT", invalidMessage);
      case undefined:
        if (data !== null) return { status: "saved", input: input.data, data };
    }
  } catch {
    // Provider failures are handled by the same recovery message as an uncertain response.
  }
  return unconfirmedCourseAction();
}
