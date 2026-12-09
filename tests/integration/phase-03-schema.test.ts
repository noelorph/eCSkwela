import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "vitest";
import { z } from "zod";
import { withCourseAuthoringFixtures } from "../support/course-authoring-fixtures";
import { assertHostedTestConfiguration, assertHostedTestReadiness, isRunOwnedFixture } from "../support/hosted-project";
import { runHostedTestSql as runTestSql } from "../support/hosted-test-sql";
import { fixtureRow, publishStudentCourse, reviseStudentCourse } from "../support/student-learning-fixtures";

const bucket = "private-course-files";
const mediaTypes = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "video/mp4",
  "text/vtt",
];
const tables = ["source_files", "processing_jobs", "extraction_runs", "source_segments", "lesson_source_refs"];
const clientOptions = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };

async function readTestSql(sql: string): Promise<Record<string, unknown>> {
  const row = z.record(z.string(), z.unknown());
  const rows = z.tuple([row]);
  return z.union([rows, z.object({ rows }).transform((result) => result.rows)])
    .parse(JSON.parse(await runTestSql(sql, "--read-only")))[0];
}

function denied(code: string | undefined) {
  expect(["42501", "PGRST202"]).toContain(code);
}

function expectKeys(value: unknown, keys: string[]) {
  expect(Object.keys(z.record(z.string(), z.unknown()).parse(value)).sort()).toEqual([...keys].sort());
}

test("FR-COURSE-02–04 and NFR-PERF-03 install logged delivery, RLS and scoped function grants", async () => {
  await assertHostedTestReadiness();
  const catalog = await readTestSql(`
    select
      (select bool_and(coalesce(relrowsecurity, false)) from pg_class where oid = any(array[
        'public.source_files', 'public.processing_jobs', 'public.extraction_runs',
        'public.source_segments', 'public.lesson_source_refs'
      ]::regclass[])) as row_security,
      (select bool_and(
        has_table_privilege('service_role', relation, 'SELECT')
        and not has_table_privilege('service_role', relation, 'INSERT, UPDATE, DELETE')
        and not has_table_privilege('anon', relation, 'SELECT, INSERT, UPDATE, DELETE')
        and not has_table_privilege('authenticated', relation, 'SELECT, INSERT, UPDATE, DELETE')
      ) from unnest(array[
        'public.source_files', 'public.processing_jobs', 'public.extraction_runs',
        'public.source_segments', 'public.lesson_source_refs'
      ]::regclass[]) relations(relation)) as table_grants,
      (select bool_and(
        has_function_privilege('service_role', operation, 'EXECUTE')
        and not has_function_privilege('anon', operation, 'EXECUTE')
        and not has_function_privilege('authenticated', operation, 'EXECUTE')
      ) from unnest(array[
        'public.finalize_source_file(uuid,uuid,uuid,uuid,text,text,text,integer)',
        'public.claim_extraction_job()',
        'public.transition_extraction_job(uuid,uuid,text,text,text,text[],jsonb)'
      ]::regprocedure[]) operations(operation)) as worker_grants,
      (select bool_and(
        has_function_privilege('authenticated', operation, 'EXECUTE')
        and not has_function_privilege('anon', operation, 'EXECUTE')
      ) from unnest(array[
        'public.start_extraction(uuid,integer,uuid,uuid,uuid)',
        'public.extraction_job_status(uuid,uuid,boolean)',
        'public.review_extraction(uuid,integer,integer,jsonb,boolean)',
        'public.save_extraction_review(uuid,integer,integer,jsonb,jsonb)',
        'public.confirm_extraction_for_generation(uuid,integer,integer,jsonb,jsonb)',
        'public.confirmed_generation_source(uuid,integer,integer)',
        'public.authorized_source_file(uuid,uuid)'
      ]::regprocedure[]) operations(operation)) as user_grants,
      (select extversion from pg_extension where extname = 'pgmq') as pgmq_version,
      (select bool_and(to_regprocedure(signature) is not null) from unnest(array[
        'pgmq.send(text,jsonb)', 'pgmq.read(text,integer,integer,jsonb)',
        'pgmq.set_vt(text,bigint,integer)', 'pgmq.delete(text,bigint)'
      ]) signatures(signature)) as pgmq_signatures,
      not has_schema_privilege('anon', 'pgmq', 'USAGE')
        and not has_schema_privilege('authenticated', 'pgmq', 'USAGE') as queue_private,
      exists (
        select 1 from pg_class where oid = 'pgmq.q_authoring'::regclass and relpersistence = 'p'
      ) as queue_logged,
      exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects'
        and policyname = 'phase_03_private_files' and permissive = 'RESTRICTIVE' and cmd = 'ALL'
      ) as storage_policy;
  `);
  expect(catalog).toEqual({
    row_security: true, table_grants: true, worker_grants: true, user_grants: true,
    pgmq_version: "1.5.1", pgmq_signatures: true, queue_private: true, queue_logged: true, storage_policy: true,
  });
}, 45_000);

test("NFR-PERF-03 extraction admission caps concurrent professors and yields to waiting work on retry", async () => {
  await withCourseAuthoringFixtures(async ({ runId, owner, createAccount }) => {
    const professors = [owner, await createAccount("second", "professor"), await createAccount("third", "professor")];
    const ownerIds = professors.map((professor) => z.uuid().parse(professor.id));
    const ownerScope = ownerIds.map((id) => `'${id}'`).join(", ");
    const sources = professors.map(() => randomUUID());
    const drafts = await Promise.all(professors.map(async ({ client }, index) => fixtureRow(
      await client.rpc("create_course_draft", { p_title: `${runId}-admission-${index}` }),
      z.object({ id: z.uuid(), draft_revision: z.number().int() }),
    )));
    const requests = drafts.map((draft, index) => ({
      p_version_id: draft.id, p_expected_revision: draft.draft_revision,
      p_source_file_id: sources[index], p_request_key: randomUUID(),
    }));

    try {
      // Only metadata is needed to exercise admission and worker claims.
      await runTestSql(`insert into public.source_files (id, owner_id, kind, object_key, original_filename, media_type, byte_size)
        values ${sources.map((id, index) =>
          `('${id}', '${ownerIds[index]}', 'document', '${ownerIds[index]}/${id}', 'fixture.pdf', 'application/pdf', 1)`
        ).join(", ")};`, "--yes");

      const results = await Promise.all(professors.map(({ client }, index) => client.rpc("start_extraction", requests[index])));
      const accepted = results.flatMap((result, index) => result.error ? [] : [{ index, id: z.uuid().parse(result.data) }]);
      expect(accepted).toHaveLength(2);
      const blocked = results.findIndex((result) => result.error !== null);
      expect(results[blocked]).toMatchObject({ data: null, error: { code: "PT429" } });
      for (const { index, id } of accepted) {
        expect(await professors[index].client.rpc("start_extraction", requests[index])).toMatchObject({ data: id, error: null });
      }

      await runTestSql(`do $fairness$
        declare first_job public.processing_jobs; waiting_job public.processing_jobs;
        begin
          if not pg_try_advisory_xact_lock(5250301) then raise exception 'Quiesce other authoring workers'; end if;
          if exists (select from public.processing_jobs where state = 'running') or exists (
            select from pgmq.q_authoring q where not exists (
              select from public.processing_jobs j where j.owner_id in (${ownerScope}) and j.queue_message_id = q.msg_id
            )
          ) then raise exception 'Expected only queued jobs from this test run'; end if;
          first_job := public.claim_extraction_job();
          if first_job.id is null or not public.transition_extraction_job(
            first_job.id, first_job.execution_token, 'retry', 'temporary_failure'
          ) then raise exception 'Expected the first fixture job to retry'; end if;
          waiting_job := public.claim_extraction_job();
          if waiting_job.id is null or waiting_job.owner_id = first_job.owner_id then
            raise exception 'Waiting professor must run before the automatic retry';
          end if;
          if not public.transition_extraction_job(waiting_job.id, waiting_job.execution_token, 'failed', 'unreadable') then
            raise exception 'Expected the waiting job to release capacity';
          end if;
        end $fairness$;`, "--yes");

      expect(await professors[blocked].client.rpc("start_extraction", requests[blocked]))
        .toMatchObject({ data: expect.any(String), error: null });
    } finally {
      await runTestSql(`do $cleanup$ begin
        perform pg_advisory_xact_lock(5250301);
        perform pgmq.delete('authoring', queue_message_id) from public.processing_jobs where owner_id in (${ownerScope});
        delete from public.processing_jobs where owner_id in (${ownerScope});
        delete from public.source_files where owner_id in (${ownerScope});
      end $cleanup$;`, "--yes");
    }
  });
}, 120_000);

test("FR-COURSE-03/04 scope original upload, import and status to current ordinary identities", async () => {
  await withCourseAuthoringFixtures(async ({ runId, owner, createAccount }) => {
    const { origin, publishableKey } = assertHostedTestConfiguration();
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!serviceKey) throw new Error("Storage fixtures require the isolated service key");
    const service = createClient(origin, serviceKey, clientOptions);
    const anonymous = createClient(origin, publishableKey, clientOptions);
    const other = await createAccount("other-professor", "professor");
    const student = await createAccount("student", "student");
    function ordinary(token: string) {
      return createClient(origin, publishableKey, { accessToken: async () => token });
    }
    const [ownerSession, otherSession, studentSession] = await Promise.all([
      owner.client.auth.getSession(), other.client.auth.getSession(), student.client.auth.getSession(),
    ]);
    const token = z.string().min(1);
    const ownerToken = token.parse(ownerSession.data.session?.access_token);
    const ownerClaims = z.object({ session_id: z.uuid() }).parse(
      JSON.parse(Buffer.from(ownerToken.split(".")[1], "base64url").toString("utf8")),
    );
    const professor = ordinary(ownerToken);
    const foreign = ordinary(token.parse(otherSession.data.session?.access_token));
    const learner = ordinary(token.parse(studentSession.data.session?.access_token));

    const bucketConfig = await service.storage.getBucket(bucket);
    expect(bucketConfig.error).toBeNull();
    expect(bucketConfig.data).toMatchObject({ id: bucket, public: false, file_size_limit: 26_214_400 });
    expect([...(bucketConfig.data?.allowed_mime_types ?? [])].sort()).toEqual([...mediaTypes].sort());

    const ownerId = z.uuid().parse(owner.id);
    const fileId = randomUUID();
    const objectKey = `${ownerId}/${fileId}`;
    const deniedUploadKey = `${ownerId}/${randomUUID()}`;
    const body = new Blob(["%PDF-1.4\n% Storage boundary fixture\n"], { type: "application/pdf" });
    const missing = randomUUID();
    const draft = fixtureRow(await owner.client.rpc("create_course_draft", { p_title: runId }),
      z.object({ id: z.uuid(), draft_revision: z.number().int() }));
    const finalize = {
      p_id: fileId, p_owner_id: ownerId, p_session_id: ownerClaims.session_id, p_version_id: draft.id,
      p_kind: "document", p_original_filename: `${runId}.pdf`, p_media_type: "application/pdf",
      p_byte_size: body.size,
    };
    const admission = {
      p_version_id: draft.id, p_expected_revision: draft.draft_revision,
      p_source_file_id: fileId, p_request_key: randomUUID(),
    };

    expect(await service.rpc("finalize_source_file", finalize)).toMatchObject({ error: { code: "23503" } });
    try {
      expect((await service.storage.from(bucket).upload(objectKey, body, { upsert: false })).error).toBeNull();

      for (const client of [anonymous, professor, foreign, learner]) {
        for (const table of tables) {
          expect((await client.from(table).select("*").limit(1)).error?.code, table).toBe("42501");
        }
        expect((await client.schema("pgmq").from("q_authoring").select("message").limit(1)).error?.code)
          .toBe("PGRST106");
        expect((await client.schema("pgmq_public").rpc("read", { queue_name: "authoring", sleep_seconds: 30, n: 1 }))
          .error?.code).toBe("PGRST106");
        denied((await client.rpc("finalize_source_file", finalize)).error?.code);
        denied((await client.rpc("claim_extraction_job")).error?.code);
        denied((await client.rpc("transition_extraction_job", {
          p_job_id: missing, p_execution_token: missing,
        })).error?.code);

        const storage = client.storage.from(bucket);
        const listing = await storage.list(ownerId);
        expect(listing.data ?? []).toHaveLength(0);
        expect((await storage.download(objectKey)).error).toBeTruthy();
        expect((await storage.createSignedUrl(objectKey, 10)).error).toBeTruthy();
        expect((await storage.upload(deniedUploadKey, body, { upsert: false })).error).toBeTruthy();
      }
      denied((await anonymous.rpc("authorized_source_file", { p_file_id: fileId })).error?.code);
      denied((await anonymous.rpc("start_extraction", admission)).error?.code);
      denied((await anonymous.rpc("extraction_job_status", { p_job_id: missing })).error?.code);
      denied((await anonymous.rpc("review_extraction", { p_run_id: missing })).error?.code);

      expect(await service.rpc("finalize_source_file", { ...finalize, p_version_id: missing }))
        .toMatchObject({ error: { code: "42501" } });
      expect(await service.rpc("finalize_source_file", { ...finalize, p_byte_size: 10_485_761 }))
        .toMatchObject({ error: { code: "23514" } });
      expect(await service.rpc("finalize_source_file", finalize)).toMatchObject({ data: fileId, error: null });
      expect(await service.rpc("finalize_source_file", finalize)).toMatchObject({ data: fileId, error: null });
      expect(await service.rpc("finalize_source_file", { ...finalize, p_original_filename: "conflict.pdf" }))
        .toMatchObject({ error: { code: "PT409" } });

      const source = await professor.rpc("authorized_source_file", { p_file_id: fileId });
      expect(source).toMatchObject({
        data: { id: fileId, kind: "document", byte_size: body.size }, error: null,
      });
      expectKeys(source.data, ["id", "kind", "original_filename", "media_type", "byte_size"]);
      for (const client of [foreign, learner]) {
        expect(await client.rpc("authorized_source_file", { p_file_id: fileId }))
          .toMatchObject({ data: null, error: null });
        expect((await client.rpc("start_extraction", admission)).error?.code).toBe("42501");
      }
      expect(await professor.rpc("authorized_source_file", { p_file_id: fileId, p_lesson_id: missing }))
        .toMatchObject({ data: null, error: null });

      const [first, repeated] = await Promise.all([
        professor.rpc("start_extraction", admission), professor.rpc("start_extraction", admission),
      ]);
      expect(first.error).toBeNull();
      const jobId = z.uuid().parse(first.data);
      expect(repeated).toMatchObject({ data: jobId, error: null });
      const delivery = await readTestSql(`
        select exists (
          select 1 from public.processing_jobs j join pgmq.q_authoring q on q.msg_id = j.queue_message_id
          where j.id = '${jobId}' and j.owner_id = '${ownerId}' and j.source_file_id = '${fileId}'
            and q.message = jsonb_build_object('job_id', j.id)
            and j.deadline_at = j.accepted_at + interval '600 seconds'
        ) as canonical_delivery;
      `);
      expect(delivery).toEqual({ canonical_delivery: true });
      expect(await professor.rpc("start_extraction", { ...admission, p_request_key: randomUUID() }))
        .toMatchObject({ data: null, error: { code: "PT429" } });
      expect((await professor.rpc("start_extraction", { ...admission, p_expected_revision: draft.draft_revision + 1 }))
        .error?.code).toBe("PT409");
      expect(await professor.rpc("extraction_job_status", { p_version_id: draft.id })).toMatchObject({
        data: { id: jobId, source_file_id: fileId, input_draft_revision: draft.draft_revision }, error: null,
      });
      for (const client of [foreign, learner]) {
        expect((await client.rpc("extraction_job_status", { p_job_id: jobId })).error?.code).toBe("42501");
        expect((await client.rpc("review_extraction", { p_run_id: missing })).error?.code).toBe("42501");
      }
      expect((await professor.rpc("review_extraction", { p_run_id: missing })).error?.code).toBe("42501");
      expect(await professor.rpc("extraction_job_status", { p_job_id: jobId, p_cancel: true })).toMatchObject({
        data: { state: "failed", failure_code: "cancelled" }, error: null,
      });
      const retryArgs = {
        ...admission, p_retry_of_job_id: jobId, p_request_key: randomUUID(),
      };
      const retry = await professor.rpc("start_extraction", retryArgs);
      expect(retry.error).toBeNull();
      const retryId = z.uuid().parse(retry.data);
      expect(retryId).not.toBe(jobId);
      const latest = await professor.rpc("extraction_job_status", { p_version_id: draft.id });
      expect(latest).toMatchObject({ data: { id: retryId, retry_of_job_id: jobId }, error: null });
      expectKeys(latest.data, [
        "id", "state", "failure_code", "source_file_id", "target_version_id", "input_draft_revision",
        "retry_of_job_id", "accepted_at", "finished_at", "extraction_run_id",
      ]);
      expect(await service.rpc("transition_extraction_job", { p_job_id: retryId, p_execution_token: missing }))
        .toMatchObject({ data: false, error: null });

      // A service-role worker may consume the shared queue only in a transaction
      // that verifies every live delivery belongs to this labelled fixture.
      await runTestSql(`
        do $work$
        declare
          claimed public.processing_jobs;
          rejected_blank boolean := false;
        begin
          if not pg_try_advisory_xact_lock(5250301) then raise exception 'Authoring worker must be quiesced'; end if;
          perform 1 from public.course_versions v join public.courses c on c.id = v.course_id
            where v.id = '${draft.id}' and c.professor_id = '${ownerId}' for share of v nowait;
          if not found then raise exception 'Expected the run-owned draft'; end if;
          lock table pgmq.q_authoring in share row exclusive mode nowait;
          if not exists (select 1 from auth.users where id = '${ownerId}'
            and starts_with(split_part(email, '@', 1), '${runId}-'))
            or exists (select 1 from public.processing_jobs where state = 'running')
            or exists (
              select 1 from pgmq.q_authoring q where not exists (
                select 1 from public.processing_jobs j
                where j.queue_message_id = q.msg_id and q.message = jsonb_build_object('job_id', j.id)
                  and j.id in ('${jobId}', '${retryId}') and j.owner_id = '${ownerId}'
                  and j.source_file_id = '${fileId}'
              )
            ) then raise exception 'Only run-owned deliveries may be claimed'; end if;
          execute 'set local role service_role';
          claimed := public.claim_extraction_job();
          if claimed.id is not null then raise exception 'Cancelled fixture delivery cannot be claimed'; end if;
          claimed := public.claim_extraction_job();
          if claimed.id is distinct from '${retryId}'::uuid or claimed.state is distinct from 'running'
            or claimed.execution_token is null then raise exception 'Expected a running claim for the retry fixture'; end if;
          if not public.transition_extraction_job(claimed.id, claimed.execution_token)
            then raise exception 'Expected the fixture claim to renew'; end if;
          begin
            if not public.transition_extraction_job(claimed.id, claimed.execution_token, 'succeeded', null,
              'fixture-blank', '{}', jsonb_build_array(jsonb_build_object(
                'position', 1, 'text', U&'\\0009\\000A\\00A0\\FEFF', 'page_number', 1, 'method', 'native')))
            then raise exception 'Expected the fixture claim to stay current'; end if;
            raise exception 'Roll back the blank worker transition probe' using errcode = 'P0099';
          exception when check_violation then rejected_blank := true;
            when sqlstate 'P0099' then null;
          end;
          if not public.transition_extraction_job(claimed.id, claimed.execution_token, 'succeeded', null,
              case when rejected_blank then 'fixture-1' else 'fixture-blank-was-accepted' end, array['partial_text'],
              '[
                {"position":1,"text":"Raw fixture text","page_number":1,"method":"native"},
                {"position":2,"text":"Second fixture text","page_number":2,"method":"ocr"},
                {"position":3,"text":"","page_number":3,"method":"unreadable"}
              ]'::jsonb)
            then raise exception 'Expected one fixture result commit'; end if;
          if public.transition_extraction_job(claimed.id, claimed.execution_token)
            then raise exception 'A terminal claim must refuse renewal'; end if;
          execute 'reset role';
          if exists (
            select 1 from pgmq.q_authoring q join public.processing_jobs j on j.queue_message_id = q.msg_id
            where j.id in ('${jobId}', '${retryId}')
          ) then raise exception 'Terminal fixture deliveries must be acknowledged'; end if;
        end
        $work$;
      `, "--yes");

      const result = await professor.rpc("extraction_job_status", { p_job_id: retryId });
      expect(result).toMatchObject({ error: null, data: { state: "succeeded" } });
      const extractionRunId = z.object({ extraction_run_id: z.uuid() }).parse(result.data).extraction_run_id;
      const review = await professor.rpc("review_extraction", { p_run_id: extractionRunId });
      expect.soft(z.object({ extractor_version: z.string() }).parse(review.data).extractor_version,
        "terminal success rejected a whitespace-only extraction").toBe("fixture-1");
      expect(review).toMatchObject({ error: null, data: {
        id: extractionRunId, job_id: retryId, outcome: "succeeded", warnings: ["partial_text"], review_revision: 0,
        segments: [
          { text: "Raw fixture text", page_number: 1, method: "native" },
          { text: "Second fixture text", page_number: 2, method: "ocr" },
          { text: "", page_number: 3, method: "unreadable" },
        ],
      } });
      expectKeys(review.data, [
        "id", "job_id", "source_file_id", "extractor_version", "outcome", "warnings", "started_at", "finished_at",
        "review_revision", "corrected_text", "confirmed_revision", "confirmed_by", "confirmed_at", "segments",
        "original_filename", "media_type", "additions",
      ]);
      const segmentId = z.object({ id: z.uuid() }).passthrough();
      const [segment, second, unreadable] = z.object({ segments: z.tuple([segmentId, segmentId, segmentId]) })
        .parse(review.data).segments;
      expectKeys(segment, ["id", "position", "text", "page_number", "slide_number", "method", "warnings"]);
      for (const client of [foreign, learner]) {
        expect((await client.rpc("review_extraction", { p_run_id: extractionRunId })).error?.code).toBe("42501");
      }

      const reviewArgs = {
        p_run_id: extractionRunId, p_expected_draft_revision: draft.draft_revision, p_expected_review_revision: 0,
      };
      expect((await professor.rpc("review_extraction", {
        ...reviewArgs, p_expected_draft_revision: draft.draft_revision + 1, p_confirm: true,
      })).error?.code).toBe("PT409");
      expect(await professor.rpc("review_extraction", { ...reviewArgs, p_confirm: true })).toMatchObject({
        error: null, data: { confirmed_revision: 0, confirmed_by: ownerId },
      });
      const blank = "\t\n\u00a0\ufeff";
      const correction = { ...reviewArgs, p_corrected_text: { [segment.id]: blank, [second.id]: "" } };
      expect(await professor.rpc("review_extraction", correction)).toMatchObject({
        error: null, data: {
          review_revision: 1, corrected_text: correction.p_corrected_text,
          confirmed_revision: null, confirmed_by: null, confirmed_at: null,
          segments: [{ text: "Raw fixture text" }, { text: "Second fixture text" }, { text: "" }],
        },
      });
      expect((await professor.rpc("review_extraction", correction)).error?.code).toBe("PT409");
      expect((await professor.rpc("review_extraction", { ...reviewArgs, p_confirm: true })).error?.code).toBe("PT409");
      const editedReview = { ...reviewArgs, p_expected_review_revision: 1 };
      expect.soft((await professor.rpc("review_extraction", { ...editedReview, p_confirm: true })).error?.code,
        "corrections replacing all usable text").toBe("23514");
      const correctedText = `${blank}${"Worked example from the source. ".repeat(10)}${blank}`;
      expect((await professor.rpc("review_extraction", {
        ...editedReview, p_corrected_text: { [unreadable.id]: correctedText },
      })).error?.code).toBe("22023");
      expect(await professor.rpc("review_extraction", {
        ...editedReview, p_corrected_text: { [segment.id]: blank, [second.id]: correctedText },
      })).toMatchObject({ error: null, data: { review_revision: 2, confirmed_revision: null } });
      expect(await professor.rpc("review_extraction", {
        ...reviewArgs, p_expected_review_revision: 2, p_confirm: true,
      })).toMatchObject({ error: null, data: { confirmed_revision: 2, confirmed_by: ownerId } });

      const generationArgs = { ...reviewArgs, p_expected_review_revision: 2 };
      const figure = {
        id: randomUUID(), segment_id: unreadable.id, figure_label: "Figure 3",
        text: "A partial or full scholarship satisfies the scholarship branch. Both other requirements still apply.",
      };
      const readableFigure = { id: randomUUID(), segment_id: second.id, text: "The labels are alternatives." };
      for (const client of [foreign, learner]) {
        expect((await client.rpc("confirm_extraction_for_generation", {
          ...generationArgs, p_additions: [figure],
        })).error?.code).toBe("42501");
        expect((await client.rpc("confirmed_generation_source", generationArgs)).error?.code).toBe("42501");
      }
      expect((await professor.rpc("confirm_extraction_for_generation", {
        ...generationArgs, p_additions: [{ ...figure, segment_id: randomUUID() }],
      })).error?.code).toBe("22023");
      expect((await professor.rpc("confirm_extraction_for_generation", {
        ...generationArgs, p_additions: [{ ...figure, text: "字".repeat(100_000) }],
      })).error?.code).toBe("23514");
      const confirmed = await professor.rpc("confirm_extraction_for_generation", {
        ...generationArgs, p_additions: [readableFigure, figure],
      });
      expect(confirmed).toMatchObject({
        error: null, data: {
          review_revision: 3, confirmed_revision: 3, confirmed_by: ownerId, additions: [readableFigure, figure],
        },
      });
      expect((await professor.rpc("confirm_extraction_for_generation", {
        ...generationArgs, p_additions: [],
      })).error?.code).toBe("PT409");
      const confirmedArgs = { ...generationArgs, p_expected_review_revision: 3 };
      const repeat = await professor.rpc("confirm_extraction_for_generation", confirmedArgs);
      expect(repeat.data).toEqual(confirmed.data);
      expect(await professor.rpc("confirmed_generation_source", confirmedArgs)).toMatchObject({
        error: null, data: { draft_id: draft.id, draft_revision: draft.draft_revision, review: confirmed.data },
      });
      const revisedFigure = { ...readableFigure, text: "Only the two scholarships are alternatives." };
      const [raced, savedCorrection] = await Promise.all([
        professor.rpc("confirm_extraction_for_generation", confirmedArgs),
        professor.rpc("save_extraction_review", {
          ...confirmedArgs, p_additions: [revisedFigure, figure],
          p_corrected_text: { [segment.id]: blank, [second.id]: correctedText },
        }),
      ]);
      expect([null, "PT409"]).toContain(raced.error?.code ?? null);
      expect(savedCorrection).toMatchObject({
        error: null, data: { review_revision: 4, confirmed_revision: null, additions: [revisedFigure, figure] },
      });
      const correctedArgs = { ...confirmedArgs, p_expected_review_revision: 4 };
      expect((await professor.rpc("confirmed_generation_source", correctedArgs)).error?.code).toBe("PT409");
      expect(await professor.rpc("confirm_extraction_for_generation", correctedArgs)).toMatchObject({
        error: null, data: { review_revision: 4, confirmed_revision: 4, additions: [revisedFigure, figure] },
      });

      function createLessonFromSegment(segmentId: string, revision: number) {
        return owner.client.rpc("save_course_draft", {
          p_version_id: draft.id, p_expected_revision: revision,
          p_changes: { lessons: [{
            id: randomUUID(), position: 1, title: "Source lesson", body_markdown: "Edited lesson text",
            required_for_completion: true, source_ref: { segment_id: segmentId, review_revision: 4 },
          }] },
        });
      }
      const blankSource = await createLessonFromSegment(segment.id, draft.draft_revision);
      expect.soft(blankSource.error?.code, "new provenance from a whitespace-only correction").toBe("PT409");
      // Continue to the positive control after a failed assertion on the original implementation.
      const currentRevision = blankSource.error ? draft.draft_revision
        : fixtureRow(blankSource, z.object({ draft_revision: z.number().int() })).draft_revision;
      const lessonDraft = fixtureRow(await createLessonFromSegment(second.id, currentRevision),
        z.object({ draft_revision: z.number().int() }));
      expect(await owner.client.rpc("owned_lesson_sources", { p_version_id: draft.id })).toMatchObject({
        error: null, data: [{ confirmed_text: correctedText, source_review_revision: 4, page_number: 2 }],
      });
      expect((await professor.rpc("confirm_extraction_for_generation", {
        ...correctedArgs, p_expected_draft_revision: lessonDraft.draft_revision,
      })).error?.code).toBe("23514");
      expect((await professor.rpc("start_extraction", {
        p_version_id: draft.id, p_source_file_id: fileId,
        p_expected_revision: lessonDraft.draft_revision, p_request_key: randomUUID(),
      })).error).toBeNull();
      expect((await professor.rpc("confirm_extraction_for_generation", {
        ...correctedArgs, p_expected_draft_revision: lessonDraft.draft_revision,
      })).error?.code).toBe("PT409");

      expect((await owner.client.rpc("delete_course_draft", {
        p_version_id: draft.id, p_expected_revision: lessonDraft.draft_revision, p_expected_assessment_revisions: {},
      })).error).toBeNull();
      expect(await professor.rpc("start_extraction", retryArgs)).toMatchObject({ data: retryId, error: null });
      expect((await professor.rpc("start_extraction", { ...retryArgs, p_request_key: randomUUID() }))
        .error?.code).toBe("42501");
      expect(await service.rpc("finalize_source_file", finalize)).toMatchObject({ data: fileId, error: null });
      expect(await service.rpc("finalize_source_file", { ...finalize, p_original_filename: "conflict.pdf" }))
        .toMatchObject({ error: { code: "PT409" } });
      expect((await owner.client.auth.signOut({ scope: "local" })).error).toBeNull();
      expect(await service.rpc("finalize_source_file", finalize)).toMatchObject({ error: { code: "42501" } });
      expect((await professor.rpc("extraction_job_status", { p_job_id: retryId })).error?.code).toBe("42501");
      expect((await professor.rpc("confirmed_generation_source", correctedArgs)).error?.code).toBe("42501");
      expect((await professor.rpc("confirm_extraction_for_generation", correctedArgs)).error?.code).toBe("42501");
      expect(await professor.rpc("authorized_source_file", { p_file_id: fileId }))
        .toMatchObject({ data: null, error: null });
    } finally {
      if (!isRunOwnedFixture(runId, `${runId}-cleanup`)) throw new Error("Invalid cleanup run");
      // Quiesce any run-owned job before removing its delivery and durable rows.
      await runTestSql(`
        do $cleanup$
        begin
          perform pg_advisory_xact_lock(5250301);
          if not exists (select 1 from auth.users where id = '${ownerId}'
            and starts_with(split_part(email, '@', 1), '${runId}-')) then
            raise exception 'Unexpected import fixture owner';
          end if;
          perform pgmq.delete('authoring', queue_message_id)
            from public.processing_jobs where owner_id = '${ownerId}' and source_file_id = '${fileId}';
          delete from public.source_segments where extraction_run_id in (
            select r.id from public.extraction_runs r join public.processing_jobs j on j.id = r.job_id
            where j.owner_id = '${ownerId}' and j.source_file_id = '${fileId}'
          );
          delete from public.extraction_runs where job_id in (
            select id from public.processing_jobs where owner_id = '${ownerId}' and source_file_id = '${fileId}'
          );
          delete from public.processing_jobs where owner_id = '${ownerId}' and source_file_id = '${fileId}';
          delete from public.source_files where owner_id = '${ownerId}' and id = '${fileId}';
        end
        $cleanup$;
      `, "--yes");
      expect((await service.storage.from(bucket).remove([objectKey, deniedUploadKey])).error).toBeNull();
    }
  });
}, 120_000);

test("FR-COURSE-02 preserves the Phase 2 published text lesson and its existing enrollment pin", async () => {
  await withCourseAuthoringFixtures(async ({ runId, owner, createAccount }) => {
    const student = await createAccount("text-student", "student");
    const course = await publishStudentCourse(owner.client, `${runId}-text`);
    const enrollment = fixtureRow(await student.client.rpc("enroll_in_course", {
      p_course_id: course.course_id, p_expected_version_id: course.id,
    }), z.object({ id: z.uuid(), course_version_id: z.uuid() }));
    expect(enrollment.course_version_id).toBe(course.id);
    const revised = await reviseStudentCourse(owner.client, course, `${runId}-revised`);
    expect(revised.id).not.toBe(course.id);
    expect(await student.client.from("enrollments").select("course_version_id").eq("id", enrollment.id).single())
      .toMatchObject({ data: { course_version_id: course.id }, error: null });
    expect(await student.client.from("lessons").select("course_version_id,body_markdown")
      .eq("id", course.lessons[0].id).single())
      .toMatchObject({ data: { course_version_id: course.id, body_markdown: course.lessons[0].body_markdown }, error: null });
  });
}, 120_000);
