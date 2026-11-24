import { z } from "zod";

export const feedbackPolicy = z.enum(["immediate", "after_attempt_limit", "never"]);

const MAX_NUMERIC_SCALE = 16_383;

export function normalizePassingPercentage(value: string): string | null {
  const parts = /^(\d*)(?:\.(\d*))?(?:e([+-]?\d+))?$/i.exec(value);
  if (!parts) return null;
  const [, whole, fraction = "", exponent = "0"] = parts;
  if (!whole && !fraction) return null;

  const shift = Number(exponent);
  const scale = fraction.length - shift;
  if (!Number.isSafeInteger(shift) || scale > MAX_NUMERIC_SCALE) return null;

  const digits = (whole + fraction).replace(/^0+/, "");
  const wholeLength = digits.length - scale;
  // A nonzero value with three whole digits is in range only when it equals 100.
  if (digits && (wholeLength > 3 || (wholeLength === 3 && !/^10*$/.test(digits)))) return null;

  if (scale <= 0) return digits ? digits.padEnd(wholeLength, "0") : "0";
  const padded = digits.padStart(scale + 1, "0");
  return `${padded.slice(0, -scale)}.${padded.slice(-scale)}`;
}

const diagnosticPolicy = z.object({
  version: z.literal(1),
  feedback: z.enum(["immediate", "never"]),
});

export function readDiagnosticPolicy(value: unknown): z.infer<typeof diagnosticPolicy> | null {
  const result = diagnosticPolicy.safeParse(value);
  return result.success ? result.data : null;
}

export const courseAssessmentPolicy = z.object({
  version: z.literal(1),
  passing_percentage: z.number().min(0).max(100),
  attempt_limit: z.union([z.literal("unlimited"), z.number().int().min(1).max(2_147_483_647)]),
  feedback: feedbackPolicy,
});

type CourseAssessmentPolicy = Omit<z.infer<typeof courseAssessmentPolicy>, "passing_percentage"> & {
  passing_percentage: string;
};

function readPassingPercentage(value: unknown): string | null {
  return typeof value === "string" ? normalizePassingPercentage(value) : null;
}

export function readAssessmentPolicy(value: unknown, passingPercentageText: unknown): CourseAssessmentPolicy | null {
  const result = courseAssessmentPolicy.safeParse(value);
  if (!result.success) return null;
  const passingPercentage = readPassingPercentage(passingPercentageText);
  return passingPercentage === null ? null : { ...result.data, passing_percentage: passingPercentage };
}

const draftPolicy = courseAssessmentPolicy.partial();

export function readDraftAssessmentPolicy(
  value: unknown, passingPercentageText: unknown,
): Partial<CourseAssessmentPolicy> | null {
  const result = draftPolicy.safeParse(value);
  if (!result.success) return null;
  const { passing_percentage: storedPercentage, ...fields } = result.data;
  if (storedPercentage === undefined) return fields;
  const passingPercentage = readPassingPercentage(passingPercentageText);
  return passingPercentage === null ? null : { ...fields, passing_percentage: passingPercentage };
}
