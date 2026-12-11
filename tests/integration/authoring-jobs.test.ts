import { execFile, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "vitest";
import { z } from "zod";
import { API_PATHS } from "@/src/config/api-paths";
import { ExtractionJobStatus, ExtractionReview } from "@/src/infrastructure/processing/import-contract";
import { DOCUMENT_MEDIA_TYPES } from "@/src/infrastructure/files/document-format";
import type { Database } from "@/src/infrastructure/supabase/database.types";
import { authCookieName } from "@/src/infrastructure/supabase/session-cookies";
import { docxFixture, pdfFixture, pptxFixture } from "../fixtures/phase-03/documents/fixtures";
import { withCourseAuthoringFixtures } from "../support/course-authoring-fixtures";
import { assertHostedTestConfiguration } from "../support/hosted-project";
import { fixtureRow } from "../support/student-learning-fixtures";

const execFileAsync = promisify(execFile);
const statusBody = z.object({ job: ExtractionJobStatus.strict(), review: ExtractionReview.strict().nullable() }).strict();
const workerEntry = fileURLToPath(new URL("../../worker/authoring.ts", import.meta.url));
const workerCategories = new Set([
  "claim_interval_invalid", "claim_lost", "claim_response_invalid", "claim_transport_error", "claim_unavailable",
  "execution_stopped", "file_cleanup_unavailable", "invalid_input", "renewal_unavailable", "temporary_failure", "transition_unconfirmed",
  "unreadable", "worker_operation_failed", "worker_ready",
]);
const launchCategories = [
  "EACCES", "ENOENT", "EPERM", "ERR_ACCESS_DENIED", "ERR_MODULE_NOT_FOUND",
  "ERR_UNKNOWN_FILE_EXTENSION", "ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX",
];

function watchWorker(worker: ReturnType<typeof spawn>) {
  const categories = new Set<string>();
  let tail = "";
  let termination: { code: number | null; signal: NodeJS.Signals | null } | null = null;
  worker.stderr?.setEncoding("utf8").on("data", (chunk: string) => {
    // Scan a bounded tail for known tags. Child messages, identifiers and stack traces stay private.
    const text = tail + chunk;
    for (const [, category] of text.matchAll(/Authoring worker\s*\{\s*code: '([a-z_]+)'/g)) {
      if (workerCategories.has(category)) categories.add(category);
    }
    for (const category of launchCategories) {
      if (text.includes(category)) categories.add(category);
    }
    tail = text.slice(-512);
  });
  const exited = new Promise<void>((resolve) => {
    worker.once("error", (error: NodeJS.ErrnoException) => {
      categories.add("spawn_error");
      if (error.code && launchCategories.includes(error.code)) categories.add(error.code);
    });
    worker.once("close", (code, signal) => {
      termination = { code, signal };
      resolve();
    });
  });
  return { exited, snapshot: () => ({ categories: [...categories], termination }) };
}

test("FR-COURSE-03/04 a verified PDF uses one durable delivery and a separate authoring worker", async () => {
  const { origin, publishableKey } = assertHostedTestConfiguration();
  const fixtureKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const workerKey = process.env.ECSKWELA_TEST_WORKER_SUPABASE_SECRET_KEY;
  const app = URL.parse(process.env.ECSKWELA_TEST_APP_BASE_URL ?? "");
  if (!process.versions.node.startsWith("24.")) throw new Error("The authoring tracer requires Node 24.");
  if (!fixtureKey || !workerKey?.startsWith("sb_secret_") || workerKey === fixtureKey || !app ||
      app.protocol !== "http:" || app.hostname !== "127.0.0.1" || !app.port ||
      app.origin !== process.env.ECSKWELA_TEST_APP_BASE_URL) {
    throw new Error("Use the guarded loopback test app, test worker secret, and separate fixture credentials.");
  }
  const service = createClient<Database>(origin, fixtureKey);
  const bucket = service.storage.from("private-course-files");
  const bytes = await readFile(new URL("../fixtures/phase-03/readable-import.pdf", import.meta.url));
  const project = new URL(origin).hostname.split(".")[0];
  const cli = process.env.ECSKWELA_TEST_SUPABASE_CLI || "supabase";

  async function sql(query: string, mode: "--read-only" | "--yes") {
    const format = mode === "--read-only" ? ["--output-format", "json"] : [];
    const { stdout } = await execFileAsync(cli,
      ["db", "query", `--remote=${project}`, mode, ...format, query],
      { env: { ...process.env, DO_NOT_TRACK: "1" }, timeout: 30_000 });
    return stdout;
  }
  async function queueCount(where: string) {
    const rows = z.tuple([z.object({ count: z.number() })]);
    return z.union([rows, z.object({ rows }).transform((result) => result.rows)]).parse(JSON.parse(
      await sql(`select count(*)::integer as count from pgmq.q_authoring ${where}`, "--read-only"),
    ))[0].count;
  }

  await withCourseAuthoringFixtures(async ({ runId, owner, createAccount }) => {
    const ownerId = z.uuid().parse(owner.id);
    const foreign = await createAccount("other-professor", "professor");
    const student = await createAccount("student", "student");
    const anonymous = createClient<Database>(origin, publishableKey);
    async function cookie(client: typeof owner.client) {
      const { data: { session } } = await client.auth.getSession();
      if (!session) throw new Error("Expected a live fixture session.");
      return `${authCookieName(origin)}=base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`;
    }
    const [ownerCookie, foreignCookie, studentCookie] = await Promise.all(
      [owner, foreign, student].map(({ client }) => cookie(client)),
    );
    const draft = fixtureRow(await owner.client.rpc("create_course_draft", { p_title: runId }),
      z.object({ id: z.uuid(), draft_revision: z.number().int() }));
    const filename = `${runId}-authoring.pdf`;
    let worker: ReturnType<typeof spawn> | undefined;
    let monitor: ReturnType<typeof watchWorker> | undefined;
    let fileId: string | undefined;

    try {
      // Claim has global lane scope. Run this isolated tracer with no other consumer or queued fixtures.
      expect(await queueCount("")).toBe(0);
      const uploadDocument = async (body: Buffer, mediaType: string, name: string) => {
        const response = await fetch(`${app.origin}${API_PATHS.FILES.UPLOAD_DOCUMENT(draft.id)}`, {
          method: "POST",
          body: Uint8Array.from(body),
          headers: { Cookie: ownerCookie, Origin: app.origin, "Content-Type": mediaType, "X-File-Name": name },
          signal: AbortSignal.timeout(45_000),
          redirect: "error",
        });
        expect(response.status).toBe(201);
        return z.object({ id: z.uuid() }).parse(await response.json()).id;
      };
      fileId = await uploadDocument(bytes, DOCUMENT_MEDIA_TYPES.pdf, filename);
      const args = {
        p_version_id: draft.id, p_expected_revision: draft.draft_revision,
        p_source_file_id: fileId, p_request_key: randomUUID(),
      };
      expect((await owner.client.rpc("start_extraction", { ...args, p_source_file_id: randomUUID() })).error?.code)
        .toBe("42501");
      expect((await owner.client.rpc("start_extraction", { ...args, p_expected_revision: draft.draft_revision + 1 }))
        .error?.code).toBe("PT409");
      for (const caller of [foreign.client, student.client]) {
        expect((await caller.rpc("start_extraction", args)).error?.code).toBe("42501");
      }

      const [first, repeat] = await Promise.all([
        owner.client.rpc("start_extraction", args), owner.client.rpc("start_extraction", args),
      ]);
      expect(first.error).toBeNull();
      const jobId = z.uuid().parse(first.data);
      expect(repeat).toMatchObject({ data: jobId, error: null });
      expect((await owner.client.rpc("start_extraction", { ...args, p_expected_revision: draft.draft_revision + 1 }))
        .error?.code).toBe("PT409");
      expect(await queueCount(`where message = jsonb_build_object('job_id', '${jobId}'::uuid)`)).toBe(1);

      function status(session?: string, id = jobId) {
        return fetch(`${app?.origin}${API_PATHS.AUTHORING.JOB(id)}`, {
          headers: session ? { Cookie: session } : {},
          signal: AbortSignal.timeout(15_000),
          redirect: "error",
        });
      }
      async function statusForOwner(id = jobId) {
        const response = await status(ownerCookie, id);
        expect(response.status).toBe(200);
        expect(response.headers.get("cache-control")).toBe("private, no-store");
        return statusBody.parse(await response.json());
      }
      expect(await statusForOwner()).toMatchObject({ job: { state: "queued", source_file_id: fileId }, review: null });
      for (const [session, expectedStatus] of [[undefined, 401], [foreignCookie, 403], [studentCookie, 403]] as const) {
        const response = await status(session);
        expect(response.status).toBe(expectedStatus);
        expect(response.headers.get("cache-control")).toBe("private, no-store");
        expect(await response.json()).toEqual({
          status: "error", code: expect.any(String), message: expect.any(String), request_id: expect.any(String),
        });
      }
      for (const caller of [anonymous, owner.client, foreign.client, student.client]) {
        expect(["42501", "PGRST202"]).toContain((await caller.rpc("claim_extraction_job")).error?.code);
        expect(["42501", "PGRST202"]).toContain((await caller.rpc("transition_extraction_job", {
          p_job_id: jobId, p_execution_token: randomUUID(),
        })).error?.code);
      }

      // Hold the run-owned claim before starting the real worker, then requeue it through the same fence.
      const claim = await service.rpc("claim_extraction_job").maybeSingle().retry(false);
      expect(claim.error?.code).toBeUndefined();
      const { execution_token: executionToken } = z.object({
        id: z.literal(jobId), owner_id: z.literal(ownerId), execution_token: z.uuid(),
        active_time: z.literal("00:00:00"),
      }).parse(claim.data);
      expect(await statusForOwner()).toMatchObject({ job: { id: jobId, state: "running" }, review: null });
      expect(await service.rpc("transition_extraction_job", {
        p_job_id: jobId, p_execution_token: executionToken, p_outcome: "retry", p_failure_code: "temporary_failure",
      }).retry(false)).toMatchObject({ data: true, error: null });
      expect(await statusForOwner()).toMatchObject({ job: { id: jobId, state: "queued" }, review: null });
      const persisted = await service.from("processing_jobs").select("active_time,non_ai_retry_count")
        .eq("id", jobId).single();
      expect(persisted.error?.code).toBeUndefined();
      expect(persisted.data?.non_ai_retry_count).toBe(1);
      const interval = z.string().regex(/^00:00:(?:[0-2][0-9]|30)(?:\.\d{1,6})?$/).safeParse(persisted.data?.active_time);
      expect(interval.success && Number(interval.data.slice(6)) > 0,
        "The Data API should preserve positive active time as a PostgreSQL interval.").toBe(true);
      expect(await queueCount(`where message = jsonb_build_object('job_id', '${jobId}'::uuid)
        and vt <= clock_timestamp()`)).toBe(1);

      worker = spawn(process.execPath, [workerEntry], {
        cwd: fileURLToPath(new URL("../..", import.meta.url)),
        env: { NODE_ENV: "test", NEXT_PUBLIC_SUPABASE_URL: origin,
          SUPABASE_SECRET_KEY: workerKey, ECSKWELA_AUTHORING_TEST: "1" },
        stdio: ["ignore", "ignore", "pipe"],
      });
      monitor = watchWorker(worker);
      const workerMonitor = monitor;
      try {
        await expect.poll(async () => {
          if (workerMonitor.snapshot().termination) return "worker_exited";
          return (await statusForOwner()).job.state;
        }, { timeout: 30_000, interval: 1_000 }).toBe("succeeded");
      } catch (error) {
        throw new Error(`Standalone authoring did not succeed. ${JSON.stringify(workerMonitor.snapshot())}`,
          { cause: error });
      }
      const { job, review } = await statusForOwner();
      expect(review).toMatchObject({
        job_id: jobId, source_file_id: fileId,
        extractor_version: "officeparser@8.9.0 + tesseract.js@7.0.0 (eng 1.0.0 best_int) + pdfjs-dist@6.5.438",
        review_revision: 0,
        segments: [{ page_number: 1, method: "native", text: expect.stringContaining("A stack removes") }],
      });
      if (!review || !review.segments[0]) throw new Error("Expected a durable page segment.");
      const reviewArgs = {
        p_run_id: review.id, p_expected_draft_revision: draft.draft_revision, p_expected_review_revision: 0,
      };
      expect((await foreign.client.rpc("review_extraction", { p_run_id: review.id })).error?.code).toBe("42501");
      expect((await owner.client.rpc("review_extraction", {
        ...reviewArgs, p_corrected_text: { [review.segments[0].id]: "A stack follows last-in, first-out order." },
      })).data).toMatchObject({ review_revision: 1, confirmed_at: null });
      expect((await owner.client.rpc("review_extraction", { ...reviewArgs, p_confirm: true })).error?.code).toBe("PT409");
      expect((await owner.client.rpc("review_extraction", {
        ...reviewArgs, p_expected_review_revision: 1, p_confirm: true,
      })).data).toMatchObject({ confirmed_revision: 1, confirmed_by: ownerId, confirmed_at: expect.any(String) });
      expect((await statusForOwner()).review?.confirmed_by).toBe(ownerId);
      expect(job.extraction_run_id).toBe(review.id);
      expect(await owner.client.from("course_versions").select("draft_revision,published_at,format")
        .eq("id", draft.id).single()).toMatchObject({
        data: { draft_revision: draft.draft_revision, published_at: null, format: "text" }, error: null,
      });
      expect(await queueCount(`where message = jsonb_build_object('job_id', '${jobId}'::uuid)`)).toBe(0);

      // Exercise each accepted media type through the app, private storage, the live queue and the same worker.
      const documents = [
        { suffix: "scan-and-mixed.pdf", format: "pdf", bytes: pdfFixture(["scan", "mixed"]), segments: [
          { page_number: 1, method: "ocr", text: "FIFO" },
          { page_number: 2, method: "native", text: "Native queue lesson" },
          { page_number: 2, method: "ocr", text: "FIFO" },
        ] },
        { suffix: "paragraphs.docx", format: "docx", bytes: docxFixture(["First paragraph", "Second paragraph"]), segments: [
          { position: 1, method: "native", text: "First paragraph" },
          { position: 2, method: "native", text: "Second paragraph" },
        ] },
        { suffix: "ordered-slides.pptx", format: "pptx", bytes: pptxFixture([2, 1]), segments: [
          { slide_number: 1, method: "native", text: "Native slide part 2" },
          { slide_number: 2, method: "native", text: "Native slide part 1" },
        ] },
      ] as const;
      for (const document of documents) {
        const mediaType = DOCUMENT_MEDIA_TYPES[document.format];
        const sourceId = await uploadDocument(document.bytes, mediaType, `${runId}-${document.suffix}`);
        const queued = await owner.client.rpc("start_extraction", {
          ...args, p_source_file_id: sourceId, p_request_key: randomUUID(),
        });
        expect(queued.error).toBeNull();
        const documentJob = z.uuid().parse(queued.data);
        await expect.poll(async () => (await statusForOwner(documentJob)).job.state,
          { timeout: 30_000, interval: 1_000, message: `${document.format} should finish through the real worker` }).toBe("succeeded");
        expect((await statusForOwner(documentJob)).review).toMatchObject({ source_file_id: sourceId, segments: document.segments });
        const original = await fetch(`${app.origin}${API_PATHS.FILES.DOWNLOAD(sourceId)}`, {
          headers: { Cookie: ownerCookie }, signal: AbortSignal.timeout(15_000), redirect: "error",
        });
        expect(original.status).toBe(200);
        expect(original.headers.get("content-type")).toBe(mediaType);
        expect(Buffer.from(await original.arrayBuffer())).toEqual(document.bytes);
      }
      expect(await queueCount("")).toBe(0);

      expect((await owner.client.auth.signOut({ scope: "local" })).error).toBeNull();
      expect((await status(ownerCookie)).status).toBe(401);
    } finally {
      if (worker && monitor) {
        worker.kill("SIGTERM");
        const kill = setTimeout(() => worker?.kill("SIGKILL"), 12_000);
        await monitor.exited;
        clearTimeout(kill);
      }
      // Discover a committed upload even if the app response was interrupted.
      await sql(`
        do $cleanup$
        begin
          perform pg_advisory_xact_lock(5250301);
          if not exists (select 1 from auth.users where id = '${ownerId}' and starts_with(email, '${runId}-'))
            then raise exception 'Unexpected authoring fixture owner'; end if;
          perform pgmq.delete('authoring', queue_message_id) from public.processing_jobs where owner_id = '${ownerId}';
          delete from public.source_segments where extraction_run_id in (
            select r.id from public.extraction_runs r join public.processing_jobs j on j.id = r.job_id
            where j.owner_id = '${ownerId}');
          delete from public.extraction_runs where job_id in (
            select id from public.processing_jobs where owner_id = '${ownerId}');
          delete from public.processing_jobs where owner_id = '${ownerId}';
          delete from public.source_files where owner_id = '${ownerId}';
        end $cleanup$;
      `, "--yes");
      const originals = await bucket.list(ownerId, { limit: 10 });
      expect(originals.error).toBeNull();
      const keys = (originals.data ?? []).map(({ name }) => `${ownerId}/${z.uuid().parse(name)}`);
      if (keys.length) expect((await bucket.remove(keys)).error).toBeNull();
    }
  });
}, 220_000);
