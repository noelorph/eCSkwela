import { z } from "zod";
import { executePaidRequest } from "../src/infrastructure/ai/execute-paid-request.ts";
import { createOpenAIProvider } from "../src/infrastructure/ai/openai-responses.ts";
import { LUNA_STANDARD_PRICING } from "../src/infrastructure/ai/paid-request.ts";
import type { Database } from "../src/infrastructure/supabase/database.types.ts";

const claimSchema = z.object({
  id: z.uuid(),
  execution_token: z.uuid(),
  kind: z.enum(["recommendation", "course_draft", "assessment_draft", "chat"]),
  dispatch_mode: z.enum(["simulated", "live"]).default("simulated"),
  claim_expires_at: z.iso.datetime({ offset: true }),
  deadline_at: z.iso.datetime({ offset: true }),
});

const decisionSchema = z.enum([
  "granted", "already_reserved", "insufficient_funds", "dispatch_disabled", "claim_expired", "access_lost", "stale_draft",
]);

type ExecutorOptions = Parameters<typeof executePaidRequest>[1];

type LedgerFunctions = Pick<Database["public"]["Functions"],
  "reserve_ai_dispatch" | "settle_ai_dispatch" | "settle_live_ai_dispatch" | "suspend_ai_dispatch_for_credits">;

type WorkerDatabase = {
  rpc: <Name extends keyof LedgerFunctions>(
    name: Name,
    args: LedgerFunctions[Name]["Args"],
  ) => PromiseLike<{ data: unknown; error: unknown }>;
};

function isLiveDispatchEnabled(): boolean {
  const env = process.env;
  return env.ECSKWELA_LIVE_AI === "1" && env.ECSKWELA_AUTHORING_TEST !== "1" &&
    env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "") === "https://mabcyssdrnklhzvizoof.supabase.co" &&
    env.ECSKWELA_LIVE_AI_PRICING_VERSION === LUNA_STANDARD_PRICING.version;
}

export function livePaidProvider(): (ExecutorOptions["provider"] & { mode: "live" }) | null {
  if (!isLiveDispatchEnabled()) return null;
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) return null;
  return { ...createOpenAIProvider({ apiKey }), mode: "live" };
}

export async function executeClaimedPaidJob(
  database: WorkerDatabase,
  receipt: unknown,
  options: {
    request: string;
    pricing: unknown;
    provider: ExecutorOptions["provider"] & { mode: "simulated" | "live" };
    chatBounds?: unknown;
    signal?: AbortSignal;
    renewedExecutionDeadline?: number;
    reserve?: (args: LedgerFunctions["reserve_ai_dispatch"]["Args"]) => PromiseLike<{ data: unknown; error: unknown }>;
  },
): Promise<Awaited<ReturnType<typeof executePaidRequest>>> {
  const claim = claimSchema.parse(receipt);
  const mode = claim.dispatch_mode;
  const live = mode === "live";
  if (options.provider.mode !== mode || (live && (!options.reserve || !isLiveDispatchEnabled() ||
      !["course_draft", "recommendation"].includes(claim.kind)))) {
    return { ok: false, jobId: claim.id, reason: "dispatch_disabled" };
  }

  const rpc = async <Name extends keyof LedgerFunctions>(
    name: Name, args: LedgerFunctions[Name]["Args"],
  ): Promise<unknown> => {
    const { data, error } = await database.rpc(name, args);
    if (error) throw new Error(`Paid job ledger operation failed: ${name}`);
    return data;
  };

  return executePaidRequest({
    jobId: claim.id,
    claimToken: claim.execution_token,
    workflow: claim.kind,
    deadline: Math.min(options.renewedExecutionDeadline ?? Date.parse(claim.claim_expires_at), Date.parse(claim.deadline_at)),
    request: options.request,
    chatBounds: options.chatBounds,
    signal: options.signal,
  }, {
    provider: options.provider,
    pricing: live ? LUNA_STANDARD_PRICING : options.pricing,
    ledger: {
      async reserve({ jobId, claimToken }, prepared) {
        const args = {
          p_job_id: jobId, p_claim_token: claimToken, p_mode: mode,
          p_digest: prepared.requestDigest, p_input: prepared.inputTokens, p_output: prepared.outputTokens,
          p_pricing: prepared.pricing,
        };
        if (!options.reserve) return decisionSchema.parse(await rpc("reserve_ai_dispatch", args));
        const { data, error } = await options.reserve(args);
        if (error) throw new Error("Course generation reservation failed.");
        return decisionSchema.parse(data);
      },
      async settle(jobId, usage) {
        if (live) {
          if (usage.cachedInputTokens === undefined || usage.cacheWriteTokens === undefined) {
            throw new Error("Live settlement requires both cache usage categories.");
          }
          await rpc("settle_live_ai_dispatch", {
            p_job_id: jobId, p_input: usage.inputTokens, p_output: usage.outputTokens,
            p_cached_input: usage.cachedInputTokens, p_cache_write: usage.cacheWriteTokens,
            ...(usage.reasoningTokens === undefined ? {} : { p_reasoning: usage.reasoningTokens }),
            ...(usage.providerRequestId ? { p_provider_request_id: usage.providerRequestId } : {}),
            ...(usage.providerResponseId ? { p_provider_response_id: usage.providerResponseId } : {}),
          });
          return;
        }
        await rpc("settle_ai_dispatch", {
          p_job_id: jobId, p_input: usage.inputTokens, p_output: usage.outputTokens,
          ...(usage.cachedInputTokens === undefined ? {} : { p_cached_input: usage.cachedInputTokens }),
        });
      },
      async suspendForCredits(jobId) {
        await rpc("suspend_ai_dispatch_for_credits", { p_job_id: jobId });
      },
    },
  });
}
