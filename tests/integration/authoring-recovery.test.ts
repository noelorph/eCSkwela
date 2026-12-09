import { execFile, fork } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { promisify } from "node:util";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "vitest";
import { z } from "zod";
import { API_PATHS } from "@/src/config/api-paths";
import { ExtractionJobStatus, ExtractionReview } from "@/src/infrastructure/processing/import-contract";
import type { Database } from "@/src/infrastructure/supabase/database.types";
import { authCookieName } from "@/src/infrastructure/supabase/session-cookies";
import { withCourseAuthoringFixtures } from "../support/course-authoring-fixtures";
import { assertHostedTestConfiguration, isRunOwnedFixture } from "../support/hosted-project";
import { fixtureRow, publishStudentCourse } from "../support/student-learning-fixtures";

const exec = promisify(execFile);
const draftRecord = z.object({ id: z.uuid(), draft_revision: z.number().int() });
const statusRecord = z.object({ job: ExtractionJobStatus, review: ExtractionReview.nullable() });
const childEvent = z.union([
  z.enum([
    "transient", "scheduled", "parsing", "parser-start", "parser-result", "parser-exit", "parser-error",
    "parser-ERR_MODULE_NOT_FOUND", "parser-ERR_WORKER_OUT_OF_MEMORY",
    "worker:worker_ready", "worker:local_authoring_lane_unavailable", "worker:claim_lost",
    "worker:renewal_unavailable", "worker:execution_stopped", "worker:transition_unconfirmed",
    "worker:claim_transport_error", "worker:claim_unavailable", "worker:claim_interval_invalid",
    "worker:claim_response_invalid", "worker:worker_operation_failed", "worker:temporary_failure",
    "worker:invalid_input", "worker:unreadable",
  ]),
  z.string().regex(/^parser-exit-code:[0-9]{1,3}$/),
]);

// Inject faults at IO/CPU boundaries only in the test subprocess. The supervisor,
// its Supabase calls, watchdog, and durable state transitions remain unmodified.
function preload(mode: "hold" | "transient" | "normal"): string {
  const source = `
    import threads from "node:worker_threads";
    import { syncBuiltinESMExports } from "node:module";
    const mode = ${JSON.stringify(mode)};
    const warn = console.warn.bind(console);
    console.warn = (...args) => {
      if (args[0] === "Authoring worker" && typeof args[1]?.code === "string") {
        process.send("worker:" + args[1].code);
      }
      warn(...args);
    };
    if (mode === "transient") {
      const realFetch = globalThis.fetch;
      let remaining = 2;
      globalThis.fetch = async (input, options) => {
        const url = new URL(input instanceof Request ? input.url : input);
        if (remaining > 0 && url.pathname.includes("/storage/v1/object/private-course-files/")) {
          remaining--;
          process.send("transient");
          return new Response(null, { status: 503 });
        }
        return realFetch(input, options);
      };
    }
    const RealWorker = threads.Worker;
    let held = false;
    threads.Worker = class extends RealWorker {
      constructor(entry, options) {
        const hold = mode === "hold" && !held && entry.pathname.endsWith("/pdf-extraction.ts");
        if (hold) {
          held = true;
          const cpu = 'console.log("fixture CPU"); const end = Date.now() + 45000; while (Date.now() < end) {}';
          entry = new URL("data:text/javascript;base64," + Buffer.from(cpu).toString("base64"));
        }
        super(entry, options);
        process.send("parser-start");
        if (hold) this.stdout.once("data", () => {
          process.send("parsing");
          setImmediate(() => process.send("scheduled"));
        });
        this.once("message", () => process.send("parser-result"));
        this.once("error", (error) => {
          process.send("parser-error");
          if (error.code === "ERR_MODULE_NOT_FOUND" || error.code === "ERR_WORKER_OUT_OF_MEMORY") {
            process.send("parser-" + error.code);
          }
        });
        this.once("exit", (code) => {
          process.send("parser-exit");
          process.send("parser-exit-code:" + code);
        });
      }
    };
    syncBuiltinESMExports();
  `;
  return `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`;
}

test("NFR-PERF-03 recovers from interruption and fences cancelled, expired, stale, moderated, and redelivered imports", async () => {
  const { origin } = assertHostedTestConfiguration();
  const fixtureKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const workerKey = process.env.ECSKWELA_TEST_WORKER_SUPABASE_SECRET_KEY;
  const app = URL.parse(process.env.ECSKWELA_TEST_APP_BASE_URL ?? "");
  if (!fixtureKey || !workerKey?.startsWith("sb_secret_") || workerKey === fixtureKey || !app ||
      app.protocol !== "http:" || app.hostname !== "127.0.0.1" || !app.port ||
      app.origin !== process.env.ECSKWELA_TEST_APP_BASE_URL) {
    throw new Error("Use the isolated project, guarded loopback app, and separate test worker and fixture keys.");
  }
  const appOrigin = app.origin;
  const service = createClient<Database>(origin, fixtureKey, { auth: { persistSession: false } });
  const bucket = service.storage.from("private-course-files");
  const bytes = await readFile(new URL("../fixtures/phase-03/readable-import.pdf", import.meta.url));
  const project = new URL(origin).hostname.split(".")[0];
  const cli = process.env.ECSKWELA_TEST_SUPABASE_CLI || "supabase";

  async function sql(query: string, readOnly = false): Promise<string> {
    const { stdout } = await exec(cli, ["db", "query", `--remote=${project}`,
      ...(readOnly ? ["--read-only", "--output-format", "json"] : ["--yes"]), query],
    { env: { ...process.env, DO_NOT_TRACK: "1" }, timeout: 25_000 });
    return stdout;
  }

  async function scalar(query: string): Promise<number> {
    const rows = z.tuple([z.object({ value: z.number() })]);
    return z.union([rows, z.object({ rows }).transform((result) => result.rows)])
      .parse(JSON.parse(await sql(query, true)))[0].value;
  }

  await withCourseAuthoringFixtures(async ({ runId, owner, createAccount, setCourseAvailability }) => {
    const ownerId = z.uuid().parse(owner.id);
    if (!isRunOwnedFixture(runId, owner.email.split("@")[0])) throw new Error("Expected a run-owned owner.");
    const label = await createAccount("foreign", "professor");
    const restricted = await createAccount("restricted", "student");
    const { data: { session } } = await owner.client.auth.getSession();
    if (!session) throw new Error("Expected a live owner session.");
    const cookie = `${authCookieName(origin)}=base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`;
    const ownerGuard = `if not exists (select 1 from auth.users where id = '${ownerId}'
      and starts_with(split_part(email, '@', 1), '${runId}-')) then
      raise exception 'Expected run-owned owner'; end if;`;
    const guardLane = `
      if not pg_try_advisory_xact_lock(5250301) then raise exception 'Quiesce other authoring workers'; end if;
      lock table pgmq.q_authoring in share row exclusive mode nowait;
      ${ownerGuard}
      if exists (select 1 from public.processing_jobs where state = 'running' and owner_id <> '${ownerId}')
        or exists (select 1 from pgmq.q_authoring q where not exists (
          select 1 from public.processing_jobs j where j.owner_id = '${ownerId}'
            and q.msg_id = j.queue_message_id and q.message = jsonb_build_object('job_id', j.id)
        )) then raise exception 'Expected only run-owned work'; end if;`;
    let activeWorker: ReturnType<typeof startWorker> | undefined;
    function startWorker(mode: Parameters<typeof preload>[0]) {
      const messages: string[] = [];
      const proc = fork("worker/authoring.ts", [], {
        execArgv: ["--import", preload(mode)],
        env: { NODE_ENV: "test", NEXT_PUBLIC_SUPABASE_URL: origin,
          SUPABASE_SECRET_KEY: workerKey, ECSKWELA_AUTHORING_TEST: "1" },
        stdio: ["ignore", "ignore", "ignore", "ipc"],
      });
      proc.on("message", (value) => {
        const event = childEvent.safeParse(value);
        if (event.success) messages.push(event.data);
      });
      const closed = new Promise<{ code: number | null; signal: NodeJS.Signals | null }>((resolve, reject) => {
        proc.once("close", (code, signal) => resolve({ code, signal }));
        proc.once("error", reject);
      });
      void closed.catch(() => {});
      return { proc, messages, closed };
    }

    async function stopWorker(signal: NodeJS.Signals = "SIGTERM") {
      if (!activeWorker) return;
      const { proc, closed } = activeWorker;
      const hardStop = setTimeout(() => proc.kill("SIGKILL"), 12_000);
      try {
        proc.kill(signal);
        return await closed;
      } finally {
        clearTimeout(hardStop);
        activeWorker = undefined;
      }
    }

    async function quiesced(statement: string): Promise<void> {
      if (activeWorker) throw new Error("Stop test workers before altering fixture timing or delivery.");
      await sql(`do $fixture$ begin ${guardLane} ${statement} end $fixture$;`);
    }

    function revision(draft: z.infer<typeof draftRecord>) {
      return { p_version_id: draft.id, p_expected_revision: draft.draft_revision };
    }
    async function createDraft(suffix: string) {
      return fixtureRow(await owner.client.rpc("create_course_draft", { p_title: `${runId}-${suffix}` }),
        draftRecord);
    }
    const draft = await createDraft("recovery");
    function startArgs(fileId: string, current = draft, retry?: string) {
      return { ...revision(current), p_source_file_id: fileId, p_request_key: randomUUID(), p_retry_of_job_id: retry };
    }

    async function uploadOriginal(current: z.infer<typeof draftRecord>, filename: string): Promise<string> {
      const response = await fetch(`${appOrigin}${API_PATHS.FILES.UPLOAD_DOCUMENT(current.id)}`, {
        method: "POST", body: bytes, redirect: "error", signal: AbortSignal.timeout(30_000),
        headers: { Cookie: cookie, Origin: appOrigin, "Content-Type": "application/pdf", "X-File-Name": filename },
      });
      expect(response.status).toBe(201);
      return z.object({ id: z.uuid() }).parse(await response.json()).id;
    }

    async function accept(args: ReturnType<typeof startArgs>): Promise<string> {
      const result = await owner.client.rpc("start_extraction", args);
      expect(result.error).toBeNull();
      return z.uuid().parse(result.data);
    }

    async function status(jobId: string) {
      const response = await fetch(`${appOrigin}${API_PATHS.AUTHORING.JOB(jobId)}`, {
        headers: { Cookie: cookie }, redirect: "error", signal: AbortSignal.timeout(10_000),
      });
      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toContain("no-store");
      return statusRecord.parse(await response.json());
    }

    async function untilState(jobId: string, state: ExtractionJobStatus["state"], timeout = 30_000) {
      await expect.poll(async () => {
        const { job } = await status(jobId);
        return {
          state: job.state,
          failure_code: job.failure_code,
          childEvents: activeWorker?.messages.slice(-20),
          childExitCode: activeWorker?.proc.exitCode,
          childSignal: activeWorker?.proc.signalCode,
        };
      }, { timeout, interval: 350 }).toMatchObject({ state });
      return status(jobId);
    }

    async function row(jobId: string) {
      const result = await service.from("processing_jobs").select(
        "state,execution_token,queue_message_id,active_time,non_ai_retry_count,finished_at,accepted_at,deadline_at,live_target_version_id",
      ).eq("id", jobId).single();
      expect(result.error).toBeNull();
      if (!result.data) throw new Error("Expected a canonical job.");
      return result.data;
    }

    function commitResult(jobId: string, executionToken: string) {
      return service.rpc("transition_extraction_job", {
        p_job_id: jobId, p_execution_token: executionToken, p_outcome: "succeeded",
        p_extractor_version: "fixture-commit",
        p_segments: [{ position: 1, page_number: 1, method: "native", text: "Fixture result." }],
      }).retry(false);
    }

    async function lateResult(jobId: string, executionToken: string) {
      expect(await commitResult(jobId, executionToken)).toMatchObject({ data: false, error: null });
    }

    async function queueSize() {
      return scalar("select count(*)::int as value from pgmq.q_authoring");
    }

    try {
      expect(await queueSize()).toBe(0);
      await quiesced("if exists (select 1 from public.processing_jobs where state = 'running') then raise exception 'Expected an empty lane'; end if;");
      const fileId = await uploadOriginal(draft, `${runId}.pdf`);
      const original = await accept(startArgs(fileId));
      activeWorker = startWorker("hold");
      await expect.poll(() => activeWorker?.messages, { timeout: 20_000 }).toContain("scheduled");
      expect(activeWorker.messages).not.toContain("parser-exit");
      const beforeCrash = await row(original);
      const discardedToken = z.uuid().parse(beforeCrash.execution_token);
      await lateResult(original, randomUUID());
      expect(await stopWorker("SIGKILL")).toEqual({ code: null, signal: "SIGKILL" });

      // Make a live delivery visible while its persisted claim is still current.
      const originalDelivery = z.number().int().positive().parse(beforeCrash.queue_message_id);
      await quiesced(`perform pgmq.set_vt('authoring', ${originalDelivery}, 0);`);
      const live = await service.rpc("claim_extraction_job").maybeSingle().retry(false);
      expect(live.error).toBeNull();
      expect(z.union([z.null(), z.object({ id: z.null() })]).safeParse(live.data).success).toBe(true);
      expect((await row(original)).execution_token).toBe(discardedToken);

      // Restart the real supervisor and let the original database lease expire.
      activeWorker = startWorker("normal");
      const recovered = await untilState(original, "succeeded", 45_000);
      await lateResult(original, discardedToken);
      expect(recovered.review).toMatchObject({ source_file_id: fileId, job_id: original, segments: [
        { page_number: 1, method: "native", text: expect.stringContaining("A stack removes") },
      ] });
      const afterCrash = await row(original);
      expect(afterCrash).toMatchObject({ non_ai_retry_count: 1, execution_token: null,
        accepted_at: beforeCrash.accepted_at, deadline_at: beforeCrash.deadline_at });
      expect(afterCrash.active_time).toMatch(/^00:00:(?:3[0-9]|4[0-9])(?:\.\d+)?$/);
      expect(await stopWorker()).toMatchObject({ code: 0 });
      expect(await queueSize()).toBe(0);

      // Restore the exact delivery identity to model postcommit redelivery.
      await quiesced(`insert into pgmq.q_authoring (msg_id, vt, message) overriding system value
        select queue_message_id, clock_timestamp(), jsonb_build_object('job_id', id)
          from public.processing_jobs where id = '${original}' and owner_id = '${ownerId}' and state = 'succeeded';`);
      activeWorker = startWorker("normal");
      await expect.poll(queueSize, { timeout: 20_000, interval: 350 }).toBe(0);
      expect(activeWorker.messages).not.toContain("parser-start");
      expect(await status(original)).toEqual(recovered);
      await stopWorker();

      const transient = await accept(startArgs(fileId));
      activeWorker = startWorker("transient");
      expect((await untilState(transient, "failed")).job.failure_code).toBe("temporary_failure");
      expect(activeWorker.messages.filter((message) => message === "transient")).toHaveLength(2);
      expect(await row(transient)).toMatchObject({ non_ai_retry_count: 1, execution_token: null });
      await stopWorker();

      const cancelled = await accept(startArgs(fileId));
      activeWorker = startWorker("hold");
      await expect.poll(() => activeWorker?.messages, { timeout: 20_000 }).toContain("scheduled");
      const cancelledToken = z.uuid().parse((await row(cancelled)).execution_token);
      for (const caller of [label.client, restricted.client]) {
        expect((await caller.rpc("extraction_job_status", { p_job_id: cancelled, p_cancel: true })).error?.code).toBe("42501");
      }
      const cancelledStatus = await owner.client.rpc("extraction_job_status", { p_job_id: cancelled, p_cancel: true });
      expect(cancelledStatus).toMatchObject({ error: null, data: { state: "failed", failure_code: "cancelled" } });
      const nextDelivery = await accept(startArgs(fileId));
      // A competing supervisor starts after the DB slot is free with work queued.
      expect(activeWorker.messages).not.toContain("parser-exit");
      const competitor = startWorker("normal");
      const reap = setTimeout(() => competitor.proc.kill("SIGKILL"), 12_000);
      try {
        expect(await competitor.closed).toEqual({ code: 1, signal: null });
      } finally {
        clearTimeout(reap);
      }
      expect((await status(nextDelivery)).job.state).toBe("queued");
      await untilState(nextDelivery, "succeeded");
      expect(activeWorker.messages.filter((message) => message === "parser-start" || message === "parser-exit"))
        .toEqual(["parser-start", "parser-exit", "parser-start", "parser-exit"]);
      await stopWorker();

      const lessonId = randomUUID();
      const edited = fixtureRow(await owner.client.rpc("save_course_draft", { ...revision(draft), p_changes: {
        lessons: [{ id: lessonId, position: 1, title: "Saved lesson", body_markdown: "Preserve me.", required_for_completion: true }],
      } }), draftRecord);
      expect(edited.draft_revision).toBeGreaterThan(draft.draft_revision);
      const retry = startArgs(fileId, edited, cancelled);
      for (const caller of [label.client, restricted.client]) {
        expect((await caller.rpc("start_extraction", retry)).error?.code).toBe("42501");
      }
      expect((await owner.client.rpc("start_extraction", { ...retry, p_expected_revision: draft.draft_revision })).error?.code)
        .toBe("PT409");
      const fresh = await accept(retry);
      expect(await accept(retry)).toBe(fresh);
      expect((await status(fresh)).job).toMatchObject({ retry_of_job_id: cancelled, source_file_id: fileId,
        input_draft_revision: edited.draft_revision, state: "queued" });
      expect(await owner.client.rpc("extraction_job_status", { p_version_id: draft.id }))
        .toMatchObject({ data: { id: fresh }, error: null });
      activeWorker = startWorker("normal");
      await untilState(fresh, "succeeded");
      await stopWorker();
      await lateResult(cancelled, cancelledToken);
      expect(await status(cancelled)).toEqual({ job: cancelledStatus.data, review: null });
      expect(await status(original)).toEqual(recovered);
      expect(await owner.client.from("lessons").select("body_markdown").eq("id", lessonId).single())
        .toMatchObject({ data: { body_markdown: "Preserve me." }, error: null });
      const downloaded = await bucket.download(`${ownerId}/${fileId}`);
      expect(downloaded.error).toBeNull();
      if (!downloaded.data) throw new Error("Expected the saved original.");
      expect(Buffer.from(await downloaded.data.arrayBuffer())).toEqual(bytes);

      const activeBound = await accept(startArgs(fileId, edited));
      // Restore a known prior interval to exercise exactly 300 seconds with a one-second claim.
      const cancelledDelivery = z.number().int().positive().parse((await row(cancelled)).queue_message_id);
      await quiesced(`perform pgmq.set_vt('authoring', ${cancelledDelivery}, 0);
        if exists (select 1 from pgmq.q_authoring where msg_id = ${cancelledDelivery}) then
          if (public.claim_extraction_job()).id is not null then raise exception 'Cancelled delivery must yield'; end if;
        end if;
        update public.processing_jobs set active_time = interval '299 seconds'
          where id = '${activeBound}' and owner_id = '${ownerId}';`);
      const activeClaim = fixtureRow(await service.rpc("claim_extraction_job").maybeSingle().retry(false),
        z.object({ id: z.literal(activeBound), execution_token: z.uuid(),
          execution_started_at: z.string(), claim_expires_at: z.string() }));
      const leaseMs = Date.parse(activeClaim.claim_expires_at) - Date.parse(activeClaim.execution_started_at);
      expect(leaseMs).toBe(1_000);
      // Wait a full lease from receipt so expiry does not rely on the local wall clock.
      await sleep(leaseMs);
      await lateResult(activeBound, activeClaim.execution_token);
      expect(await row(activeBound)).toMatchObject({
        state: "running", execution_token: activeClaim.execution_token, finished_at: null,
      });
      expect(await status(activeBound)).toMatchObject({ job: { state: "failed", failure_code: "timed_out" }, review: null });
      expect(await row(activeBound)).toMatchObject({ active_time: "00:05:00", execution_token: null });
      const totalBound = await accept(startArgs(fileId, edited));
      await quiesced(`update public.processing_jobs set (accepted_at, deadline_at) = (now() - interval '600 seconds', now())
          where id = '${totalBound}' and owner_id = '${ownerId}';`);
      for (const id of [activeBound, totalBound]) {
        expect(await status(id)).toMatchObject({ job: { state: "failed", failure_code: "timed_out" }, review: null });
      }

      const activeDelivery = z.number().int().positive().parse((await row(activeBound)).queue_message_id);
      await quiesced(`perform pgmq.set_vt('authoring', ${activeDelivery}, 0);`);
      const stale = await accept(startArgs(fileId, edited));
      const current = fixtureRow(await owner.client.rpc("save_course_draft", {
        ...revision(edited), p_changes: { summary: "The latest saved summary." },
      }), draftRecord);
      activeWorker = startWorker("normal");
      expect((await untilState(stale, "failed")).job.failure_code).toBe("stale_draft");
      expect(activeWorker.messages).not.toContain("parser-exit");
      expect(await row(stale)).toMatchObject({ non_ai_retry_count: 0, execution_token: null });
      await stopWorker();
      expect(await accept(retry)).toBe(fresh);
      expect((await owner.client.rpc("start_extraction", { ...retry, p_expected_revision: current.draft_revision })).error?.code)
        .toBe("PT409");

      const doomed = await createDraft("concurrent-delete");
      const orphaned = await accept(startArgs(fileId, doomed));
      const claim = fixtureRow(await service.rpc("claim_extraction_job").maybeSingle().retry(false),
        z.object({ id: z.literal(orphaned), execution_token: z.uuid() }));
      await quiesced(`update public.processing_jobs set execution_started_at = now() - interval '31 seconds',
        claim_expires_at = now() - interval '1 second' where id = '${orphaned}' and owner_id = '${ownerId}';`);
      // Connection A takes the lane then the job. The deletion RPC must reach
      // the FK update while holding the draft lock before claim recovery runs.
      const marker = Math.floor(Math.random() * 1_000_000_000) + 1;
      const recovering = sql(`do $race$
        declare cutoff timestamptz := clock_timestamp() + interval '12 seconds';
        begin
          ${ownerGuard}
          perform pg_advisory_xact_lock(5250301);
          perform 1 from public.processing_jobs where id = '${orphaned}' and owner_id = '${ownerId}' for update;
          if not found then raise exception 'Expected race fixture'; end if;
          perform pg_advisory_xact_lock(5250304, ${marker});
          loop
            perform pg_stat_clear_snapshot();
            exit when exists (
              select 1 from pg_stat_activity a
              join pg_locks waiting on waiting.pid = a.pid and not waiting.granted
              join pg_locks held on held.pid = pg_backend_pid() and held.granted
                and waiting.transactionid = held.transactionid
              where waiting.locktype = 'transactionid' and held.locktype = 'transactionid'
                and strpos(a.query, 'delete_course_draft') > 0
                and pg_backend_pid() = any(pg_blocking_pids(a.pid))
            );
            if clock_timestamp() >= cutoff then raise exception 'Draft deletion never waited for the job lock'; end if;
            perform pg_sleep(0.025);
          end loop;
          if (public.claim_extraction_job()).id is not null then raise exception 'Recovered claim must yield'; end if;
        end $race$;`);
      // Keep observation errors from dropping the still-running race transaction.
      void recovering.catch(() => {});
      try {
        await expect.poll(() => scalar(`select count(*)::int as value from pg_locks
          where locktype = 'advisory' and classid = 5250304 and objid = ${marker} and objsubid = 2 and granted`),
        { timeout: 8_000, interval: 250 }).toBe(1);
        const deleting = owner.client.rpc("delete_course_draft", { ...revision(doomed), p_expected_assessment_revisions: {} })
          .retry(false);
        const [, deleted] = await Promise.all([recovering, deleting]);
        expect(deleted).toMatchObject({ data: doomed.id, error: null });
      } finally {
        await recovering;
      }
      await lateResult(orphaned, claim.execution_token);
      expect(await row(orphaned)).toMatchObject({ live_target_version_id: null, non_ai_retry_count: 1 });
      activeWorker = startWorker("normal");
      expect((await untilState(orphaned, "failed")).job.failure_code).toBe("stale_draft");
      await stopWorker();
      expect(await queueSize()).toBe(0);

      const published = await publishStudentCourse(owner.client, `${runId}-moderation`);
      const moderatedDraft = fixtureRow(await owner.client.rpc("revise_course", {
        p_course_id: published.course_id, p_expected_published_version_id: published.id,
      }), draftRecord);
      const moderatedFileId = await uploadOriginal(moderatedDraft, `${runId}-moderation.pdf`);
      const retained = await accept(startArgs(moderatedFileId, moderatedDraft));
      const retainedClaim = fixtureRow(await service.rpc("claim_extraction_job").maybeSingle().retry(false),
        z.object({ id: z.literal(retained), execution_token: z.uuid() }));
      expect(await commitResult(retained, retainedClaim.execution_token)).toMatchObject({ data: true, error: null });
      const retainedResult = await status(retained);
      expect(retainedResult).toMatchObject({
        job: { state: "succeeded", extraction_run_id: expect.any(String) },
        review: { job_id: retained, segments: [{ text: "Fixture result." }] },
      });

      const retryable = await accept(startArgs(moderatedFileId, moderatedDraft));
      const retryableClaim = fixtureRow(await service.rpc("claim_extraction_job").maybeSingle().retry(false),
        z.object({ id: z.literal(retryable), execution_token: z.uuid() }));
      expect(await service.rpc("transition_extraction_job", {
        p_job_id: retryable, p_execution_token: retryableClaim.execution_token,
        p_outcome: "failed", p_failure_code: "temporary_failure",
      }).retry(false)).toMatchObject({ data: true, error: null });

      const queuedRetry = startArgs(moderatedFileId, moderatedDraft, retryable);
      const queued = await accept(queuedRetry);
      await setCourseAvailability(published.course_id, "archived");

      const blockedClaim = await service.rpc("claim_extraction_job").maybeSingle().retry(false);
      expect(blockedClaim.error).toBeNull();
      expect(z.union([z.null(), z.object({ id: z.null() })]).safeParse(blockedClaim.data).success).toBe(true);

      // Exercise a running claim on a separate course after the queued job releases capacity.
      const runningCourse = await publishStudentCourse(owner.client, `${runId}-running-moderation`);
      const runningDraft = fixtureRow(await owner.client.rpc("revise_course", {
        p_course_id: runningCourse.course_id, p_expected_published_version_id: runningCourse.id,
      }), draftRecord);
      const runningFileId = await uploadOriginal(runningDraft, `${runId}-running-moderation.pdf`);
      const running = await accept(startArgs(runningFileId, runningDraft));
      const runningClaim = fixtureRow(await service.rpc("claim_extraction_job").maybeSingle().retry(false),
        z.object({ id: z.literal(running), execution_token: z.uuid() }));
      await setCourseAvailability(runningCourse.course_id, "archived");
      await lateResult(running, runningClaim.execution_token);
      for (const id of [running, queued]) {
        expect(await status(id)).toMatchObject({
          job: { state: "failed", failure_code: "access_lost", extraction_run_id: null }, review: null,
        });
        expect(await row(id)).toMatchObject({ non_ai_retry_count: 0, execution_token: null });
      }

      for (const state of ["archived", "unpublished"] as const) {
        if (state === "unpublished") await setCourseAvailability(published.course_id, state);
        expect(await owner.client.rpc("start_extraction", startArgs(moderatedFileId, moderatedDraft)))
          .toMatchObject({ data: null, error: { code: "42501" } });
        expect(await owner.client.rpc("start_extraction", startArgs(moderatedFileId, moderatedDraft, retryable)))
          .toMatchObject({ data: null, error: { code: "42501" } });
        expect(await accept(queuedRetry)).toBe(queued);
        expect(await status(retained)).toEqual(retainedResult);
        const originalResponse = await fetch(`${appOrigin}${API_PATHS.FILES.DOWNLOAD(moderatedFileId)}`, {
          headers: { Cookie: cookie }, redirect: "error", signal: AbortSignal.timeout(10_000),
        });
        expect(originalResponse.status).toBe(200);
        expect(Buffer.from(await originalResponse.arrayBuffer())).toEqual(bytes);
      }
      expect(await queueSize()).toBe(0);

      const contested = await accept(startArgs(fileId, current));
      const contestedClaim = fixtureRow(await service.rpc("claim_extraction_job").maybeSingle().retry(false),
        z.object({ id: z.literal(contested), execution_token: z.uuid() }));
      const [cancel, commit] = await Promise.all([
        owner.client.rpc("extraction_job_status", { p_job_id: contested, p_cancel: true }).retry(false),
        commitResult(contested, contestedClaim.execution_token),
      ]);
      expect(cancel.error).toBeNull();
      expect(commit.error).toBeNull();
      const committed = z.boolean().parse(commit.data);
      const winner = await status(contested);
      expect(winner.job).toEqual(cancel.data);
      expect(await row(contested)).toMatchObject({ execution_token: null, non_ai_retry_count: 0 });
      if (committed) {
        expect(winner.job).toMatchObject({ state: "succeeded", failure_code: null, extraction_run_id: expect.any(String) });
        expect(winner.review).toMatchObject({
          id: winner.job.extraction_run_id, job_id: contested, segments: [{ text: "Fixture result." }],
        });
        expect(await queueSize()).toBe(0);
      } else {
        expect(winner).toMatchObject({
          job: { state: "failed", failure_code: "cancelled", extraction_run_id: null }, review: null,
        });
      }
      await lateResult(contested, contestedClaim.execution_token);
      expect(await status(contested)).toEqual(winner);
    } finally {
      try {
        await stopWorker();
      } finally {
        await sql(`do $cleanup$ begin
          ${ownerGuard}
          perform pg_advisory_xact_lock(5250301);
          perform pgmq.delete('authoring', q.msg_id) from public.processing_jobs j
            join pgmq.q_authoring q on q.msg_id = j.queue_message_id and q.message = jsonb_build_object('job_id', j.id)
            where j.owner_id = '${ownerId}';
          delete from public.source_segments where extraction_run_id in (
            select r.id from public.extraction_runs r join public.processing_jobs j on j.id = r.job_id
            where j.owner_id = '${ownerId}');
          delete from public.extraction_runs where job_id in (
            select id from public.processing_jobs where owner_id = '${ownerId}');
          delete from public.processing_jobs where owner_id = '${ownerId}';
          delete from public.source_files where owner_id = '${ownerId}';
        end $cleanup$;`);
        const originals = await bucket.list(ownerId, { limit: 10 });
        expect(originals.error).toBeNull();
        const keys = (originals.data ?? []).map(({ name }) => `${ownerId}/${z.uuid().parse(name)}`);
        if (keys.length) expect((await bucket.remove(keys)).error).toBeNull();
      }
    }
  });
}, 300_000);
