import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { cache } from "react";
import { z } from "zod";
import { readCurrentAccess } from "@/src/lib/access/require-current-access";
import type { Database } from "@/src/lib/supabase/database.types";
import type { CourseActionState } from "./action-state";

type CourseRole = "professor" | "student";
type CourseClient = SupabaseClient<Database>;

// Reuse the verified access check during the render. Mutations still check independently.
export const readCoursePageAccess = cache(() => readCurrentAccess());

export async function readCourseAccess(role: CourseRole): Promise<{ client: CourseClient; userId: string } | null> {
  const current = await readCoursePageAccess();
  if (current.status !== "granted" || current.access.role !== role) return null;
  return current.access;
}

type DatabaseResponse<T> = { data: T | null; error: { code: string; message?: string } | null };

export function readCourseData<T>(response: DatabaseResponse<T>): T | null {
  if (response.error) throw new Error("The course information could not be loaded.");
  return response.data;
}

// These results may be written back as complete draft snapshots.
export async function readAllCourseData<T>(
  readPage: (first: number, last: number) => PromiseLike<DatabaseResponse<T[]> & { count: number | null }>,
): Promise<T[]> {
  const rows: T[] = [];
  let expectedCount: number | null = null;
  do {
    const page = await readPage(rows.length, rows.length + 499);
    const pageRows = readCourseData(page);
    if (!pageRows || page.count === null || (expectedCount !== null && expectedCount !== page.count) ||
        (!pageRows.length && rows.length < page.count) || rows.length + pageRows.length > page.count) {
      throw new Error("The complete course information could not be loaded. Reload to try again.");
    }
    expectedCount = page.count;
    for (const row of pageRows) rows.push(row);
  } while (rows.length < expectedCount);
  return rows;
}

export const versionFields = {
  version_id: z.uuid(),
  draft_revision: z.string().regex(/^[1-9][0-9]*$/).transform(Number).pipe(z.number().int().max(2_147_483_647)),
};
export const explicitBoolean = z.enum(["true", "false"]).transform((value) => value === "true");

export function jsonFormField<Input>(schema: z.ZodType<Input>) {
  return z.string().transform((value, context): unknown => {
    try {
      return JSON.parse(value) as unknown;
    } catch {
      context.addIssue({ code: "custom", message: "Enter a valid value." });
      return z.NEVER;
    }
  }).pipe(schema);
}

export const distinctIds = z.array(z.uuid()).refine(
  (ids) => new Set(ids).size === ids.length,
  "Select each item only once.",
);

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

type MutationResult<T> = { status: "saved"; data: T } | CourseActionError;
const unavailableMutationMessage = "The request could not be confirmed. Reload to check your saved work.";

export async function runCourseMutation<Input, Data>(
  role: CourseRole,
  schema: z.ZodType<Input>,
  form: FormData,
  invalidMessage: string,
  conflictMessage: string,
  mutate: (client: CourseClient, input: Input) => PromiseLike<DatabaseResponse<Data>>,
): Promise<MutationResult<Data>> {
  try {
    const current = await readCurrentAccess();
    if (current.status === "denied" && current.reason === "provider-unavailable") {
      return actionFailure("UNAVAILABLE", unavailableMutationMessage);
    }
    if (current.status !== "granted") {
      return actionFailure("AUTHENTICATION_REQUIRED", "Sign in with an approved account to continue.");
    }
    if (current.access.role !== role) {
      return actionFailure("PERMISSION_DENIED", "This account cannot perform that action.");
    }
    const input = schema.safeParse(Object.fromEntries(form));
    if (!input.success) {
      const fields = Object.fromEntries(input.error.issues
        .filter((issue) => typeof issue.path[0] === "string")
        .map((issue) => [issue.path[0], issue.message]));
      return actionFailure("INVALID_INPUT", invalidMessage, fields);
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
        if (data !== null) return { status: "saved", data };
    }
  } catch {
    // Provider failures are handled by the same recovery message as an uncertain response.
  }
  return actionFailure("UNAVAILABLE", unavailableMutationMessage);
}
