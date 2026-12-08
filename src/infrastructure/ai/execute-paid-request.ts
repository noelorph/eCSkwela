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

export type PaidLedger = {
  reserve: (claim: Pick<PaidJob, "jobId" | "claimToken">, prepared: PreparedRequest) => Promise<DispatchDecision>;
  settle: (jobId: string, usage: { inputTokens: number; outputTokens: number; cachedInputTokens?: number }) => Promise<void>;
  suspendForCredits: (jobId: string) => Promise<void>;
};

type Dependencies = {
  pricing: unknown;
  ledger: PaidLedger;
  provider: {
    countInput: (request: string, signal: AbortSignal) => Promise<unknown>;
    generateOnce: (request: string, signal: AbortSignal) => Promise<unknown>;
  };
};

const providerResponse = z.object({
  status: z.unknown(),
  usage: z.object({
    input_tokens: z.int().nonnegative(),
    output_tokens: z.int().nonnegative(),
    input_tokens_details: z.object({ cached_tokens: z.int().nonnegative() }).optional(),
  }),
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

  const { input_tokens: actualInput, output_tokens: actualOutput, input_tokens_details: details } = parsed.data.usage;
  const cachedInputTokens = details?.cached_tokens ?? 0;
  if (cachedInputTokens > actualInput || (cachedInputTokens > 0 && !prepared.pricing.cachedInputUsdPerMillion)) {
    return fail("charge_unknown");
  }

  try {
    await retryLedgerWrite(() => deps.ledger.settle(job.jobId, {
      inputTokens: actualInput,
      outputTokens: actualOutput,
      ...(cachedInputTokens > 0 ? { cachedInputTokens } : {}),
    }));
  } catch {
    return fail("ledger_unavailable");
  }

  if (isExpired()) return fail("claim_expired");
  if (parsed.data.status !== "completed" || actualOutput >= prepared.outputTokens) return fail("incomplete_response");
  return { ok: true, response };
}
