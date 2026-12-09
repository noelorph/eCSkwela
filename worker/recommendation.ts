import { setTimeout as sleep } from "node:timers/promises";
import { z } from "zod";
import {
  generateMockRecommendation, recommendationContextSchema, validateRecommendationGraph,
} from "../src/features/recommendations/graph/recommendation-graph.ts";
import type { Database, Json } from "../src/infrastructure/supabase/database.types.ts";
import { executeClaimedPaidJob } from "./paid-job.ts";

const claimSchema = z.object({
  id: z.uuid(),
  execution_token: z.uuid(),
  claim_expires_at: z.iso.datetime({ offset: true }),
  deadline_at: z.iso.datetime({ offset: true }),
  kind: z.literal("recommendation"),
  refresher: z.boolean(),
  context: z.unknown(),
});

const mockPricing = {
  model: "gpt-6-luna", version: "recommendation-mock-1", inputUsdPerMillion: "0.10", outputUsdPerMillion: "0.50",
};
const mockResponse = z.object({ recommendation: z.unknown(), optionalPracticeCourseIds: z.array(z.uuid()) });
const coverageResponse = z.object({ coverageGap: z.string().min(1) });
const renewMs = 10_000;

type Functions = Pick<Database["public"]["Functions"],
  "claim_recommendation_job" | "finish_recommendation_job" | "reserve_recommendation_dispatch" |
  "renew_recommendation_job" | "reserve_ai_dispatch" | "settle_ai_dispatch" | "settle_live_ai_dispatch" |
  "suspend_ai_dispatch_for_credits">;
type WorkerDatabase = {
  rpc: <Name extends keyof Functions>(
    name: Name, args: Functions[Name]["Args"],
  ) => PromiseLike<{ data: unknown; error: unknown }>;
};

export async function processRecommendationClaim(
  database: WorkerDatabase, receipt: unknown, shutdown: AbortSignal,
): Promise<boolean> {
  const claim = claimSchema.parse(receipt);
  const claimIdentity = { p_job_id: claim.id, p_claim_token: claim.execution_token };
  const finish = async (outcome: Json): Promise<boolean> => {
    if (shutdown.aborted) return false;
    const { data, error } = await database.rpc("finish_recommendation_job", { ...claimIdentity, p_outcome: outcome });
    return !error && data === true;
  };
  const context = recommendationContextSchema.safeParse(claim.context);
  if (!context.success) return finish({
    failure: "invalid_input", message: "Mock AI: The prepared evidence could not be read. Request a new preview.",
  });

  const heartbeat = new AbortController();
  const work = AbortSignal.any([shutdown, heartbeat.signal]);
  const renew = (async () => {
    while (!work.aborted) {
      await sleep(renewMs, undefined, { signal: work }).catch(() => {});
      if (work.aborted) break;
      const renewal = await database.rpc("renew_recommendation_job", claimIdentity);
      if (renewal.error || renewal.data !== true) heartbeat.abort();
    }
  })().catch(() => heartbeat.abort());

  try {
    const request = JSON.stringify({
      model: mockPricing.model, reasoning: { effort: "low" },
      input: JSON.stringify({ context: context.data, refresher: claim.refresher }),
      max_output_tokens: 6000,
    });
    // The simulated ledger uses UTF-8 byte counts. No provider SDK or transport is called.
    const units = (value: string): number => Buffer.byteLength(value, "utf8");
    const dispatched = await executeClaimedPaidJob(database, claim, {
      pricing: mockPricing,
      request,
      signal: work,
      reserve: (args) => database.rpc("reserve_recommendation_dispatch", args),
      provider: {
        mode: "simulated",
        countInput: async (serializedRequest) => units(serializedRequest),
        generateOnce: async (serializedRequest) => {
          const generated = generateMockRecommendation(context.data, { refresher: claim.refresher });
          const result = generated.status === "ready"
            ? { recommendation: generated.graph, optionalPracticeCourseIds: generated.optionalPracticeCourseIds }
            : { coverageGap: generated.message };
          return { status: "completed", ...result, usage: {
            input_tokens: units(serializedRequest), output_tokens: units(JSON.stringify(result)),
          } };
        },
      },
    });
    if (work.aborted) return false;
    if (!dispatched.ok) return await finish({
      failure: dispatched.reason, message: "Mock AI: The preview could not be generated. Request a new preview.",
    });

    const coverage = coverageResponse.safeParse(dispatched.response);
    if (coverage.success) return await finish({
      failure: "invalid_input", message: `Mock AI: ${coverage.data.coverageGap}`,
    });
    const proposed = mockResponse.parse(dispatched.response);
    const validation = validateRecommendationGraph(proposed.recommendation, context.data);
    if (validation.status === "invalid") return await finish({
      failure: "invalid_input", message: `Mock AI: ${validation.message}`,
    });
    return await finish({
      graph: { ...validation.graph, explanation: `Mock AI: ${validation.graph.explanation}` },
      optionalPracticeCourseIds: proposed.optionalPracticeCourseIds,
    });
  } finally {
    heartbeat.abort();
    await renew;
  }
}

export async function runRecommendationLane(database: WorkerDatabase, signal: AbortSignal): Promise<void> {
  while (!signal.aborted) {
    try {
      const { data, error } = await database.rpc("claim_recommendation_job", {});
      if (error) console.warn("Recommendation worker", { code: "claim_unavailable" });
      else if (data !== null && !signal.aborted && !await processRecommendationClaim(database, data, signal)) {
        console.warn("Recommendation worker", { code: "transition_unconfirmed" });
      }
    } catch {
      console.warn("Recommendation worker", { code: "operation_failed" });
    }
    await sleep(1000, undefined, { signal }).catch(() => {});
  }
}
