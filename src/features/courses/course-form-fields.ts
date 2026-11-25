import "server-only";

import { z } from "zod";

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
