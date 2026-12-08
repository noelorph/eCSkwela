import { z } from "zod";
import { executePaidRequest } from "../src/infrastructure/ai/execute-paid-request.ts";
import type { Database } from "../src/infrastructure/supabase/database.types.ts";

const claimSchema = z.object({
  id: z.uuid(),
  execution_token: z.uuid(),
  kind: z.enum(["recommendation", "course_draft", "assessment_draft", "chat"]),
  claim_expires_at: z.iso.datetime({ offset: true }),
  deadline_at: z.iso.datetime({ offset: true }),
});

const decisionSchema = z.enum([
  "granted", "already_reserved", "insufficient_funds", "dispatch_disabled", "claim_expired", "access_lost", "stale_draft",
]);

type ExecutorOptions = Parameters<typeof executePaidRequest>[1];

type LedgerFunctions = Pick<Database["public"]["Functions"],
  "reserve_ai_dispatch" | "settle_ai_dispatch" | "suspend_ai_dispatch_for_credits">;

type WorkerDatabase = {
  rpc: <Name extends keyof LedgerFunctions>(
    name: Name,
    args: LedgerFunctions[Name]["Args"],
  ) => PromiseLike<{ data: unknown; error: unknown }>;
};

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
  // Issue #21 verifies live counting, rates, and transport before live mode is enabled.
  if (options.provider.mode !== "simulated") {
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
    pricing: options.pricing,
    ledger: {
      async reserve({ jobId, claimToken }, prepared) {
        const args = {
          p_job_id: jobId, p_claim_token: claimToken, p_mode: "simulated",
          p_digest: prepared.requestDigest, p_input: prepared.inputTokens, p_output: prepared.outputTokens,
          p_pricing: prepared.pricing,
        };
        if (!options.reserve) return decisionSchema.parse(await rpc("reserve_ai_dispatch", args));
        const { data, error } = await options.reserve(args);
        if (error) throw new Error("Course generation reservation failed.");
        return decisionSchema.parse(data);
      },
      async settle(jobId, usage) {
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
