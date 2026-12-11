import { z } from "zod";
import { preparePaidRequest } from "./paid-request.ts";
import type { PreparedRequest } from "./paid-request.ts";

export type DispatchDecision =
  | "granted" | "already_reserved" | "insufficient_funds" | "dispatch_disabled" | "claim_expired" | "access_lost" | "stale_draft";

type PaidJob = {
  jobId: string;
  claimToken: string;
  workflow: string;
  request: string;
  deadline: number;
  chatBounds?: unknown;
  signal?: AbortSignal;
};

export type PaidUsage = {
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens?: number;
  cacheWriteTokens?: number;
  reasoningTokens?: number;
};

type Settlement = PaidUsage & { providerRequestId?: string; providerResponseId?: string };

export type PaidLedger = {
  reserve: (claim: Pick<PaidJob, "jobId" | "claimToken">, prepared: PreparedRequest) => Promise<DispatchDecision>;
  settle: (jobId: string, usage: Settlement) => Promise<void>;
  suspendForCredits: (jobId: string) => Promise<void>;
};

export type PaidProvider = {
  countInput: (request: string, signal: AbortSignal) => Promise<unknown>;
  generateOnce: (request: string, signal: AbortSignal) => Promise<unknown>;
};

type Dependencies = {
  pricing: unknown;
  ledger: PaidLedger;
  provider: PaidProvider;
};

const billedTokens = z.int().nonnegative();
const providerResponse = z.object({
  status: z.unknown().optional(),
  model: z.unknown().optional(),
  service_tier: z.unknown().optional(),
  id: z.string().min(1).max(255).optional(),
  providerRequestId: z.string().min(1).max(255).optional(),
  output: z.unknown().optional(),
  usage: z.object({
    input_tokens: billedTokens,
    output_tokens: billedTokens,
    input_tokens_details: z.object({
      cached_tokens: billedTokens, cache_write_tokens: billedTokens.optional(),
    }).optional(),
    output_tokens_details: z.object({ reasoning_tokens: billedTokens }).optional(),
  }),
});
const outputMessage = z.object({
  type: z.literal("message"),
  content: z.array(z.object({ type: z.string() })),
});

const creditExhaustion = z.object({ code: z.literal("insufficient_quota") });

type Failure = Exclude<DispatchDecision, "granted"> |
  "invalid_request" | "request_bounds" | "pricing_unavailable" | "count_unavailable" |
  "ledger_unavailable" | "charge_unknown" | "provider_credits_exhausted" | "incomplete_response";

type Outcome =
  | { ok: true; response: unknown }
  | { ok: false; jobId: string; reason: Failure };

async function retryLedgerWrite(write: () => Promise<void>): Promise<void> {
  try {
    await write();
  } catch {
    await write();
  }
}

export async function executePaidRequest(job: PaidJob, deps: Dependencies): Promise<Outcome> {
  const fail = (reason: Failure): Outcome => ({ ok: false, jobId: job.jobId, reason });
  const remaining = Math.floor(job.deadline - Date.now());
  if (!Number.isSafeInteger(remaining) || remaining <= 0 || job.signal?.aborted) return fail("claim_expired");
  const timeout = AbortSignal.timeout(Math.min(remaining, 2_147_483_647));
  const signal = job.signal ? AbortSignal.any([job.signal, timeout]) : timeout;
  // An awaited operation can resume before the timeout callback runs.
  const isExpired = () => signal.aborted || Date.now() >= job.deadline;

  let inputTokens: unknown;
  try {
    // The count adapter must use a verified method that cannot incur an unreserved charge.
    inputTokens = await deps.provider.countInput(job.request, signal);
  } catch {
    return fail(isExpired() ? "claim_expired" : "count_unavailable");
  }

  const prepared = preparePaidRequest({ ...job, pricing: deps.pricing, inputTokens });
  if (!prepared.ok) return fail(prepared.reason);
  if (isExpired()) return fail("claim_expired");

  try {
    const decision = await deps.ledger.reserve({ jobId: job.jobId, claimToken: job.claimToken }, prepared);
    if (decision !== "granted") return fail(decision);
  } catch {
    return fail("ledger_unavailable");
  }
  if (isExpired()) return fail("claim_expired");

  let response: unknown;
  try {
    response = await deps.provider.generateOnce(prepared.request, signal);
  } catch (error) {
    if (!creditExhaustion.safeParse(error).success) return fail("charge_unknown");
    try {
      await retryLedgerWrite(() => deps.ledger.suspendForCredits(job.jobId));
    } catch {
      return fail("ledger_unavailable");
    }
    return fail("provider_credits_exhausted");
  }

  const parsed = providerResponse.safeParse(response);
  if (!parsed.success) return fail("charge_unknown");

  const result = parsed.data;
  const usage = result.usage;
  const actualInput = usage.input_tokens;
  const actualOutput = usage.output_tokens;
  const details = usage.input_tokens_details;
  const cachedInputTokens = details?.cached_tokens ?? 0;
  const cacheWriteTokens = details?.cache_write_tokens;
  const reasoningTokens = usage.output_tokens_details?.reasoning_tokens;
  const { pricing } = prepared;
  if (pricing.cacheWriteUsdPerMillion && (
    result.model !== pricing.model || result.service_tier !== "default" ||
    !details || cacheWriteTokens === undefined
  )) return fail("charge_unknown");
  if (cachedInputTokens + (cacheWriteTokens ?? 0) > actualInput ||
      (cachedInputTokens > 0 && !pricing.cachedInputUsdPerMillion) ||
      (cacheWriteTokens && !pricing.cacheWriteUsdPerMillion) ||
      (reasoningTokens ?? 0) > actualOutput) return fail("charge_unknown");

  try {
    await retryLedgerWrite(() => deps.ledger.settle(job.jobId, {
      inputTokens: actualInput,
      outputTokens: actualOutput,
      ...(cachedInputTokens > 0 || cacheWriteTokens !== undefined ? { cachedInputTokens } : {}),
      ...(cacheWriteTokens !== undefined ? { cacheWriteTokens } : {}),
      ...(reasoningTokens !== undefined ? { reasoningTokens } : {}),
      ...(result.providerRequestId ? { providerRequestId: result.providerRequestId } : {}),
      ...(result.id ? { providerResponseId: result.id } : {}),
    }));
  } catch {
    return fail("ledger_unavailable");
  }

  if (isExpired()) return fail("claim_expired");
  const refused = Array.isArray(result.output) && result.output.some((item: unknown) => {
    const message = outputMessage.safeParse(item);
    return message.success && message.data.content.some(({ type }) => type === "refusal");
  });
  if (result.status !== "completed" || actualOutput >= prepared.outputTokens || refused) return fail("incomplete_response");
  return { ok: true, response };
}
