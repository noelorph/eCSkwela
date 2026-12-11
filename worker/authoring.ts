import { setTimeout as sleep } from "node:timers/promises";
import { createAdminClient } from "@supabase/server/core";
import { z } from "zod";
import { DOCUMENT_MAX_BYTES } from "../src/infrastructure/files/pdf.ts";
import { documentFormat } from "../src/infrastructure/files/document-format.ts";
import type { Database } from "../src/infrastructure/supabase/database.types.ts";
import { runCourseGeneration } from "./course-generation.ts";
import { reserveAuthoringLane } from "./authoring-lane.ts";
import { reconcileExpiredCourseFileUploads } from "./file-reconciliation.ts";
import { runDocumentSlot } from "./pdf-slot.ts";
import { runRecommendationLane } from "./recommendation.ts";

type Transition = Database["public"]["Functions"]["transition_extraction_job"]["Args"];
const CLAIM_MS = 30_000;
const RENEW_MS = 10_000;
const ACTIVE_MS = 300_000;
const FILE_CLEANUP_INTERVAL_MS = 60_000;
const EXTRACTOR = "officeparser@8.9.0 + tesseract.js@7.0.0 (eng 1.0.0 best_int) + pdfjs-dist@6.5.438";
const TEST_ORIGIN = "https://hoshihrcjuklyyhacktd.supabase.co";
const timing = z.object({
  id: z.uuid(),
  owner_id: z.uuid(),
  source_file_id: z.uuid(),
  execution_token: z.uuid(),
  execution_started_at: z.iso.datetime({ offset: true }),
  claim_expires_at: z.iso.datetime({ offset: true }),
  deadline_at: z.iso.datetime({ offset: true }),
  active_time: z.string().regex(/^00:[0-5][0-9]:[0-5][0-9](?:\.\d+)?$/),
  state: z.literal("running"),
  kind: z.literal("document_extraction"),
});
type Claim = z.infer<typeof timing>;

function clientFromEnvironment() {
  const url = URL.parse(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || url.protocol !== "https:" || !url.hostname.endsWith(".supabase.co") ||
      url.href !== `${url.origin}/` || !key || !/^sb_secret_[\w-]+$/.test(key)) {
    throw new Error("Authoring worker requires a Supabase project URL and its server secret.");
  }
  if (process.env.ECSKWELA_AUTHORING_TEST === "1" && url.origin !== TEST_ORIGIN) {
    throw new Error("Authoring test worker requires the isolated eCSkwela-test project.");
  }

  return createAdminClient<Database>({
    env: { url: url.origin, secretKeys: { default: key } },
    supabaseOptions: {
      global: {
        fetch: (input, init) => {
          const timeout = AbortSignal.timeout(8_000);
          return fetch(input, {
            ...init, redirect: "error", cache: "no-store",
            signal: init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout,
          });
        },
      },
    },
  });
}
type Client = ReturnType<typeof clientFromEnvironment>;

function warn(code: string, jobId?: string): void {
  console.warn("Authoring worker", { code, jobId });
}

async function extract(client: Client, job: Claim, signal: AbortSignal): Promise<Partial<Transition>> {
  const source = await client.from("source_files").select("bucket_id,object_key,media_type,byte_size,original_filename")
    .eq("id", job.source_file_id).eq("owner_id", job.owner_id).eq("kind", "document")
    .abortSignal(signal).maybeSingle().retry(false);
  if (source.error) throw new Error("Source lookup failed.");
  const format = source.data && documentFormat(source.data.original_filename, source.data.media_type);
  if (!source.data || !format ||
      source.data.bucket_id !== "private-course-files" ||
      source.data.object_key !== `${job.owner_id}/${job.source_file_id}` ||
      source.data.byte_size < 1 || source.data.byte_size > DOCUMENT_MAX_BYTES) {
    return { p_outcome: "failed", p_failure_code: "invalid_input" };
  }

  const { bucket_id, object_key, byte_size } = source.data;
  signal.throwIfAborted();
  const download = await client.storage.from(bucket_id).download(object_key, {}, { signal }).asStream();
  if (download.error) throw new Error("Source download failed.");

  // Allocate only the database-verified size, even if the storage response is malformed.
  const bytes = new ArrayBuffer(byte_size);
  const destination = new Uint8Array(bytes);
  const reader = download.data.getReader();
  let size = 0;
  try {
    for (;;) {
      signal.throwIfAborted();
      const chunk = await reader.read();
      if (chunk.done) break;
      if (size + chunk.value.byteLength > byte_size) throw new Error("Source size mismatch.");
      destination.set(chunk.value, size);
      size += chunk.value.byteLength;
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
  if (size !== byte_size) throw new Error("Source size mismatch.");

  const result = await runDocumentSlot(bytes, format, signal);
  return {
    p_outcome: result.failure ? "failed" : "succeeded",
    ...(result.failure ? { p_failure_code: result.failure } : {}),
    p_extractor_version: EXTRACTOR,
    p_warnings: result.warnings,
    p_segments: result.segments,
  };
}

async function processClaim(client: Client, job: Claim, requestedAt: number, shutdown: AbortSignal): Promise<void> {
  const work = new AbortController();
  const heartbeat = new AbortController();
  const signal = AbortSignal.any([work.signal, shutdown]);
  const started = Date.parse(job.execution_started_at);
  const [, minutes, seconds] = job.active_time.split(":").map(Number);
  // Use relative database times on a monotonic clock. Starting at request dispatch leaves room for network delay.
  const hardStop = requestedAt + Math.min(
    Date.parse(job.deadline_at) - started, ACTIVE_MS - minutes * 60_000 - seconds * 1000,
  );
  let claimStop = hardStop;
  let watchdog: ReturnType<typeof setTimeout> | undefined;
  function setWatchdog(expiresAt: number): void {
    clearTimeout(watchdog);
    claimStop = Math.min(expiresAt, hardStop);
    const remaining = claimStop - performance.now();
    if (remaining <= 0) work.abort();
    else watchdog = setTimeout(() => work.abort(), remaining);
  }
  setWatchdog(requestedAt + Date.parse(job.claim_expires_at) - started);

  function transition(args: Partial<Transition> = {}) {
    return client.rpc("transition_extraction_job", {
      ...args, p_job_id: job.id, p_execution_token: job.execution_token,
    }).retry(false);
  }

  const renew = (async () => {
    let nextRenewal = requestedAt + RENEW_MS;
    while (!signal.aborted && !heartbeat.signal.aborted) {
      await sleep(Math.max(0, nextRenewal - performance.now()), undefined, {
        signal: AbortSignal.any([signal, heartbeat.signal]),
      });
      if (signal.aborted || heartbeat.signal.aborted) return;
      const renewAt = performance.now();
      const renewal = await transition();
      if (renewal.error || renewal.data !== true) {
        warn("claim_lost", job.id);
        work.abort();
        return;
      }
      setWatchdog(renewAt + CLAIM_MS);
      nextRenewal = renewAt + RENEW_MS;
    }
  })().catch(() => {
    if (!signal.aborted && !heartbeat.signal.aborted) {
      warn("renewal_unavailable", job.id);
      work.abort();
    }
  });

  try {
    let outcome: Partial<Transition>;
    try {
      outcome = await extract(client, job, signal);
    } catch {
      outcome = { p_outcome: "retry", p_failure_code: "temporary_failure" };
    }
    heartbeat.abort();
    await renew;
    if (signal.aborted || performance.now() >= claimStop) {
      if (!shutdown.aborted) warn("execution_stopped", job.id);
      return;
    }

    const committed = await transition(outcome);
    if (committed.error || committed.data !== true) warn("transition_unconfirmed", job.id);
    else if (outcome.p_failure_code) warn(outcome.p_failure_code, job.id);
  } finally {
    heartbeat.abort();
    await renew;
    clearTimeout(watchdog);
  }
}

async function run(): Promise<void> {
  const client = clientFromEnvironment();
  const lane = await reserveAuthoringLane().catch(() => null);
  if (!lane) {
    warn("local_authoring_lane_unavailable");
    process.exitCode = 1;
    return;
  }
  if (process.env.ECSKWELA_AUTHORING_TEST === "1") warn("worker_ready");
  const shutdown = new AbortController();
  const stop = () => shutdown.abort();
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  const recommendations = runRecommendationLane(client, shutdown.signal);
  let generationFirst = false;
  async function serviceGeneration(): Promise<boolean> {
    try {
      const { error, data } = await client.rpc("claim_course_generation").retry(false);
      if (error) warn("generation_claim_unavailable");
      if (error || !data || shutdown.signal.aborted) return false;
      await runCourseGeneration(client, data, shutdown.signal);
      return true;
    } catch {
      warn("generation_operation_failed");
      return true;
    }
  }
  async function serviceExtraction(): Promise<boolean> {
    try {
      const requestedAt = performance.now();
      const response = await client.rpc("claim_extraction_job").maybeSingle().retry(false);
      if (response.error) warn(response.status === 0 ? "claim_transport_error" : "claim_unavailable");
      else if (!shutdown.signal.aborted) {
        const result: unknown = response.data;
        // PostgREST may represent a null composite as a row of null fields.
        if (result !== null && !z.object({ id: z.null() }).safeParse(result).success) {
          const claim = timing.safeParse(result);
          if (claim.success) {
            await processClaim(client, claim.data, requestedAt, shutdown.signal);
            return true;
          } else {
            warn(claim.error.issues.some(({ path }) => path[0] === "active_time")
              ? "claim_interval_invalid" : "claim_response_invalid");
          }
        }
      }
    } catch {
      warn("worker_operation_failed");
    }
    return false;
  }
  let nextFileCleanupAt = performance.now();
  try {
    while (!shutdown.signal.aborted) {
      const lanes = generationFirst ? [serviceGeneration, serviceExtraction] : [serviceExtraction, serviceGeneration];
      generationFirst = !generationFirst;
      for (const service of lanes) {
        if (shutdown.signal.aborted || await service()) break;
      }
      if (!shutdown.signal.aborted && performance.now() >= nextFileCleanupAt) {
        const reconciled = await reconcileExpiredCourseFileUploads(client).catch(() => false);
        if (!reconciled) warn("file_cleanup_unavailable");
        nextFileCleanupAt = performance.now() + FILE_CLEANUP_INTERVAL_MS;
      }
      await sleep(1_000, undefined, { signal: shutdown.signal }).catch(() => {});
    }
  } finally {
    shutdown.abort();
    await recommendations;
    process.off("SIGINT", stop);
    process.off("SIGTERM", stop);
    await new Promise<void>((resolve) => lane.close(() => resolve()));
  }
}

await run();
