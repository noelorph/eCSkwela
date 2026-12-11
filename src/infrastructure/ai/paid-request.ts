import { createHash } from "node:crypto";
import { z } from "zod";

const tokenCount = z.int().positive();
const textFormat = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("text") }),
  z.strictObject({
    type: z.literal("json_schema"),
    name: z.string().min(1),
    description: z.string().optional(),
    strict: z.literal(true),
    schema: z.record(z.string(), z.unknown()),
  }),
]);

export const paidRequestSchema = z.strictObject({
  model: z.literal("gpt-6-luna"),
  reasoning: z.strictObject({ effort: z.literal("low") }),
  service_tier: z.literal("default").optional(),
  instructions: z.string().optional(),
  input: z.string().min(1),
  max_output_tokens: tokenCount,
  text: z.strictObject({ format: textFormat }).optional(),
  store: z.literal(false).optional(),
  truncation: z.literal("disabled").optional(),
});

const price = z.string().regex(/^\d{1,8}(?:\.\d{1,6})?$/).refine((value) => /[1-9]/.test(value));
const pricingSchema = z.strictObject({
  version: z.string().trim().min(1),
  model: paidRequestSchema.shape.model,
  inputUsdPerMillion: price,
  outputUsdPerMillion: price,
  cachedInputUsdPerMillion: price.optional(),
  cacheWriteUsdPerMillion: price.optional(),
  context: z.literal("standard-global-30m").optional(),
  verifiedOn: z.iso.date().optional(),
  reference: z.url().optional(),
});

const boundsSchema = z.strictObject({ inputTokens: tokenCount, outputTokens: tokenCount });
const workflowSchema = z.enum(["recommendation", "course_draft", "assessment_draft", "chat"]);
const draftingBounds = { inputTokens: 48_000, outputTokens: 12_000 };
const boundsByWorkflow = {
  recommendation: { inputTokens: 24_000, outputTokens: 6_000 },
  course_draft: draftingBounds,
  assessment_draft: draftingBounds,
};

type Pricing = z.infer<typeof pricingSchema>;

export const LUNA_STANDARD_PRICING = {
  version: "luna-standard-global-2026-12-09",
  model: "gpt-6-luna",
  context: "standard-global-30m",
  verifiedOn: "2026-12-09",
  reference: "https://developers.openai.com/api/docs/models/gpt-6-luna#pricing",
  inputUsdPerMillion: "0.10",
  cachedInputUsdPerMillion: "0.01",
  cacheWriteUsdPerMillion: "0.125",
  outputUsdPerMillion: "0.50",
} as const satisfies Pricing;
export type PreparedRequest = {
  request: string;
  requestDigest: string;
  inputTokens: number;
  outputTokens: number;
  pricing: Pricing;
  reservedUsd: string;
};
type Preparation =
  | ({ ok: true } & PreparedRequest)
  | { ok: false; reason: "invalid_request" | "request_bounds" | "pricing_unavailable" };

function parseRequest(request: string) {
  try {
    const json: unknown = JSON.parse(request);
    return paidRequestSchema.safeParse(json);
  } catch {
    return undefined;
  }
}

function millionths(value: string): bigint {
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole + fraction.padEnd(6, "0"));
}

function reserveMaximumUsd(pricing: Pricing, inputTokens: number, outputTokens: number): string {
  const ordinaryRate = millionths(pricing.inputUsdPerMillion);
  const cacheWriteRate = millionths(pricing.cacheWriteUsdPerMillion ?? pricing.inputUsdPerMillion);
  const maximumInputRate = ordinaryRate > cacheWriteRate ? ordinaryRate : cacheWriteRate;
  const trillionths =
    BigInt(inputTokens) * maximumInputRate +
    BigInt(outputTokens) * millionths(pricing.outputUsdPerMillion);
  const digits = trillionths.toString().padStart(13, "0");
  const fraction = digits.slice(-12).replace(/0+$/, "");
  return fraction ? `${digits.slice(0, -12)}.${fraction}` : digits.slice(0, -12);
}

export function preparePaidRequest(input: {
  workflow: unknown;
  request: string;
  inputTokens: unknown;
  pricing: unknown;
  chatBounds?: unknown;
}): Preparation {
  const workflow = workflowSchema.safeParse(input.workflow);
  const request = parseRequest(input.request);
  if (!workflow.success || !request?.success) return { ok: false, reason: "invalid_request" };

  const bounds = boundsSchema.safeParse(
    workflow.data === "chat" ? input.chatBounds : boundsByWorkflow[workflow.data],
  );
  const count = tokenCount.safeParse(input.inputTokens);
  const outputTokens = request.data.max_output_tokens;
  if (!bounds.success || !count.success ||
      count.data > bounds.data.inputTokens || outputTokens > bounds.data.outputTokens) {
    return { ok: false, reason: "request_bounds" };
  }

  const pricing = pricingSchema.safeParse(input.pricing);
  if (!pricing.success || (pricing.data.cachedInputUsdPerMillion !== undefined
      && millionths(pricing.data.cachedInputUsdPerMillion) > millionths(pricing.data.inputUsdPerMillion))) {
    return { ok: false, reason: "pricing_unavailable" };
  }

  return {
    ok: true,
    request: input.request,
    requestDigest: createHash("sha256").update(input.request).digest("hex"),
    inputTokens: count.data,
    outputTokens,
    pricing: pricing.data,
    reservedUsd: reserveMaximumUsd(pricing.data, count.data, outputTokens),
  };
}
