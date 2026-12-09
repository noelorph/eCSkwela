import { setTimeout as sleep } from "node:timers/promises";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { questionTypes, validateGeneration } from "../src/features/courses/authoring/generation/contract.ts";
import { simulatedDraft } from "../src/features/courses/authoring/generation/mock.ts";
import { confirmedSource } from "../src/infrastructure/processing/import-contract.ts";
import type { Database, Json } from "../src/infrastructure/supabase/database.types.ts";
import { executeClaimedPaidJob } from "./paid-job.ts";

const RENEW_MS = 10_000;
const LEASE_MS = 30_000;
const OUTPUT_LIMIT = 12_000;
const SIMULATED_PRICE = { model: "gpt-6-luna", version: "course-draft-simulator", inputUsdPerMillion: "0.01", outputUsdPerMillion: "0.01" };
const claimSchema = z.object({
  id: z.uuid(), execution_token: z.uuid(), kind: z.literal("course_draft"),
  claim_expires_at: z.iso.datetime({ offset: true }), deadline_at: z.iso.datetime({ offset: true }),
  active_deadline_at: z.iso.datetime({ offset: true }),
});
const preparedSchema = z.object({
  source: z.unknown(),
  types: questionTypes,
  topics: z.array(z.object({ id: z.uuid(), name: z.string() })).min(1),
});
const failureSchema = z.object({ failure: z.enum(["access_lost", "stale_draft", "claim_expired"]) });

// A deterministic mock estimate over the whole serialised request. Live counting belongs to #21.
function simulatedTokens(text: string): number {
  return Math.max(1, Math.ceil(Buffer.byteLength(text, "utf8") / 4));
}

export async function runCourseGeneration(
  client: SupabaseClient<Database>,
  input: unknown,
  shutdown: AbortSignal,
  generate: (request: Parameters<typeof simulatedDraft>[0]) => unknown = simulatedDraft,
): Promise<void> {
  const claim = claimSchema.parse(input);
  const args = { p_job_id: claim.id, p_token: claim.execution_token };
  const heartbeat = new AbortController();
  const signal = AbortSignal.any([shutdown, heartbeat.signal]);
  const activeDeadline = Date.parse(claim.active_deadline_at);
  let watchdog: ReturnType<typeof setTimeout> | undefined;
  function watchLease(expiresAt: number) {
    clearTimeout(watchdog);
    const remaining = Math.min(expiresAt, activeDeadline) - Date.now();
    if (remaining <= 0) heartbeat.abort();
    else watchdog = setTimeout(() => heartbeat.abort(), remaining);
  }
  watchLease(Date.parse(claim.claim_expires_at));
  const renew = (async () => {
    while (!signal.aborted) {
      await sleep(RENEW_MS, undefined, { signal });
      const renewalRequestedAt = Date.now();
      const { data, error } = await client.rpc("renew_course_generation", args).retry(false);
      if (error || !data) heartbeat.abort();
      else watchLease(renewalRequestedAt + LEASE_MS);
    }
  })().catch(() => heartbeat.abort());

  async function finish(failure: string | null, changes: Json = null): Promise<void> {
    if (signal.aborted) return;
    const { error, data } = await client.rpc("finish_course_generation", {
      ...args, ...(failure ? { p_failure: failure } : { p_changes: changes }),
    }).retry(false);
    if (error || !data) throw new Error("Course generation outcome was not confirmed.");
  }

  try {
    const { data, error } = await client.rpc("prepare_course_generation", args).retry(false);
    if (error) throw new Error("Course generation input was unavailable.");
    const failure = failureSchema.safeParse(data);
    if (failure.success) {
      await finish(failure.data.failure);
      return;
    }
    const parsed = preparedSchema.safeParse(data);
    if (!parsed.success) {
      await finish("invalid_input");
      return;
    }
    const request = { ...parsed.data, source: confirmedSource(parsed.data.source) };
    const serialized = JSON.stringify({
      model: "gpt-6-luna", reasoning: { effort: "low" }, store: false,
      instructions: "Produce editable course details, text lessons, and one assessment with the selected question types, answer keys, and source citations.",
      input: JSON.stringify(request), max_output_tokens: OUTPUT_LIMIT,
    });
    const outcome = await executeClaimedPaidJob(client, claim, {
      request: serialized, pricing: SIMULATED_PRICE, signal, renewedExecutionDeadline: activeDeadline,
      reserve: (reservation) => client.rpc("reserve_course_generation", reservation).retry(false),
      provider: {
        mode: "simulated",
        async countInput(text) { return simulatedTokens(text); },
        async generateOnce(text, signal) {
          signal.throwIfAborted();
          const output = await generate(request);
          const outputTokens = simulatedTokens(JSON.stringify(output) ?? "null");
          return {
            status: outputTokens >= OUTPUT_LIMIT ? "incomplete" : "completed", output,
            usage: { input_tokens: simulatedTokens(text), output_tokens: Math.min(outputTokens, OUTPUT_LIMIT) },
          };
        },
      },
    });
    if (!outcome.ok) {
      await finish(outcome.reason);
      return;
    }
    let changes: Json;
    try {
      changes = validateGeneration(z.object({ output: z.unknown() }).parse(outcome.response).output, request);
    } catch {
      await finish("incomplete_response");
      return;
    }
    await finish(null, changes);
  } catch {
    // The terminal write is idempotent, including when a successful commit's response was lost.
    await finish("temporary_failure");
  } finally {
    heartbeat.abort();
    await renew;
    clearTimeout(watchdog);
  }
}
