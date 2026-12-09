import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "vitest";
import { z } from "zod";
import type { Database } from "@/src/infrastructure/supabase/database.types";
import { generationReceipt, validateGeneration } from "@/src/features/courses/authoring/generation/contract";
import { simulatedDraft } from "@/src/features/courses/authoring/generation/mock";
import { confirmedSource } from "@/src/infrastructure/processing/import-contract";
import { runCourseGeneration } from "../../worker/course-generation";
import { withCourseAuthoringFixtures } from "../support/course-authoring-fixtures";
import { assertIdleGenerationQueues, cleanGenerationFixtures, FIGURE_EXPLANATION, seedGenerationExtraction } from "../support/course-generation-fixtures";
import { assertHostedTestConfiguration } from "../support/hosted-project";
import { runHostedTestSql } from "../support/hosted-test-sql";

test("FR-COURSE-05 and FR-ASSESS-01/02 atomically apply a confirmed source once across chat races, delivery and retry", async () => {
  await assertIdleGenerationQueues();
  const { origin } = assertHostedTestConfiguration();
  const key = process.env.ECSKWELA_TEST_WORKER_SUPABASE_SECRET_KEY;
  if (!key?.startsWith("sb_secret_") || key === process.env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("Use separate isolated worker and fixture credentials.");
  }
  const service = createClient<Database>(origin, key, { auth: { persistSession: false } });
  await withCourseAuthoringFixtures(async ({ owner, createAccount, createTopic, runId }) => {
    try {
      const foreign = await createAccount("other-professor", "professor");
      const topicId = await createTopic("Logic");
      const { data, error } = await owner.client.rpc("create_course_draft", { p_title: `${runId} saved title`, p_format: "text" });
      expect(error).toBeNull();
      const draft = z.object({ id: z.uuid(), draft_revision: z.int() }).parse(data);
      const extraction = await seedGenerationExtraction(runId, owner.id, draft.id);
      const chatArgs = { p_version_id: draft.id, p_request_key: randomUUID(), p_revision: 0,
        p_message: "Use both types" };
      const alternative = { ...chatArgs, p_request_key: randomUUID(), p_message: "Use both formats" };
      const sends = await Promise.all([
        owner.client.rpc("course_generation_chat", chatArgs),
        owner.client.rpc("course_generation_chat", alternative),
      ]);
      expect(sends.map(({ error }) => error?.code ?? "accepted").sort()).toEqual(["PT409", "accepted"]);
      const winner = sends[0].error ? alternative : chatArgs;
      const current = await owner.client.rpc("course_generation_chat", { p_version_id: draft.id });
      expect(current).toMatchObject({ error: null, data: {
        revision: 1, types: ["multiple_choice", "true_false"], turns: [{ message: winner.p_message }],
      } });
      expect(await owner.client.rpc("course_generation_chat", winner)).toEqual(current);
      expect((await foreign.client.rpc("course_generation_chat", { p_version_id: draft.id })).error?.code).toBe("42501");
      expect((await foreign.client.rpc("course_generation_status", { p_version_id: draft.id })).error?.code).toBe("42501");
      expect((await owner.client.rpc("claim_course_generation")).error).toBeTruthy();

      const figureId = randomUUID();
      const args = {
        p_version_id: draft.id, p_draft_revision: draft.draft_revision, p_run_id: extraction.run,
        p_review_revision: 0, p_request_key: randomUUID(), p_preference_revision: 1,
        p_corrections: { [extraction.first]: "Higher learning eligibility" },
        p_additions: [{ segment_id: extraction.figure, id: figureId, figure_label: "Figure 3", text: FIGURE_EXPLANATION }],
      };
      expect((await foreign.client.rpc("admit_course_generation", args)).error?.code).toBe("42501");
      expect((await owner.client.rpc("admit_course_generation", { ...args, p_preference_revision: 0 })).error?.code).toBe("PT409");
      await runHostedTestSql(`
        do $rollback_check$
        begin
          begin
            create function pg_temp.reject_generation_enqueue() returns trigger language plpgsql as $trigger$
            begin
              if exists (select 1 from public.processing_jobs j where j.id::text = new.message ->> 'job_id'
                and j.owner_id = '${owner.id}' and j.live_target_version_id = '${draft.id}')
              then raise sqlstate 'PT427'; end if;
              return new;
            end
            $trigger$;
            create trigger fixture_reject_generation_enqueue before insert on pgmq.q_course_generation
              for each row execute function pg_temp.reject_generation_enqueue();
            perform set_config('request.jwt.claims', jsonb_build_object('sub', '${owner.id}',
              'session_id', (select id from auth.sessions where user_id = '${owner.id}' order by created_at desc limit 1),
              'amr', jsonb_build_array(jsonb_build_object('method', 'password', 'timestamp', 1)))::text, true);
            begin
              perform public.admit_course_generation('${draft.id}', ${draft.draft_revision}, '${extraction.run}', 0,
                '{}'::jsonb, null, 1, '${args.p_request_key}');
              raise exception 'Expected fixture enqueue failure';
            exception when sqlstate 'PT427' then null;
            end;
            if exists (select 1 from public.extraction_runs where id = '${extraction.run}' and confirmed_revision is not null)
              or exists (select 1 from public.processing_jobs where owner_id = '${owner.id}' and kind = 'course_draft')
            then raise exception 'Enqueue failure left data behind'; end if;
            raise sqlstate 'PT428';
          exception when sqlstate 'PT428' then null;
          end;
        end
        $rollback_check$;
      `, "--yes");
      const [accepted, repeated] = await Promise.all([
        owner.client.rpc("admit_course_generation", args), owner.client.rpc("admit_course_generation", args),
      ]);
      expect(accepted.error).toBeNull();
      expect(repeated.data).toEqual(accepted.data);
      const first = generationReceipt.parse(accepted.data);
      expect(first.review).toMatchObject({ review_revision: 1, confirmed_revision: 1, confirmed_by: owner.id });
      expect((await owner.client.rpc("admit_course_generation", { ...args, p_request_key: randomUUID() })).error?.code).toBe("PT409");

      const abandoned = await service.rpc("claim_course_generation");
      expect(abandoned.data).toMatchObject({ id: first.job.id });
      const oldToken = z.object({ execution_token: z.uuid() }).parse(abandoned.data).execution_token;
      // Stand in for a stopped worker and make the delivery visible for its successor.
      await runHostedTestSql(`
        do $abandon$
        begin
          update public.processing_jobs set execution_started_at = clock_timestamp() - interval '31 seconds',
            claim_expires_at = clock_timestamp() - interval '1 second' where id = '${first.job.id}';
          perform pgmq.set_vt('course_generation', message_id, 0)
          from private.course_generation_requests where job_id = '${first.job.id}';
        end
        $abandon$;
      `, "--yes");
      expect(await service.rpc("finish_course_generation", {
        p_job_id: first.job.id, p_token: oldToken, p_failure: "temporary_failure", p_changes: null,
      })).toMatchObject({ error: null, data: false });

      const newer = await owner.client.rpc("save_course_draft", {
        p_version_id: draft.id, p_expected_revision: draft.draft_revision, p_changes: { summary: "Keep this newer professor summary." },
      });
      expect(newer.error).toBeNull();
      const reclaimed = await service.rpc("claim_course_generation");
      expect(reclaimed.data).toMatchObject({ id: first.job.id });
      let dispatches = 0;
      const simulate: typeof simulatedDraft = (input) => {
        dispatches += 1;
        return simulatedDraft(input);
      };
      await runCourseGeneration(service, reclaimed.data, new AbortController().signal, simulate);
      expect(dispatches).toBe(0);
      expect(await owner.client.rpc("course_generation_status", { p_version_id: draft.id })).toMatchObject({
        error: null, data: { id: first.job.id, state: "failed", failure_code: "stale_draft" },
      });
      expect((await owner.client.from("lessons").select("id").eq("course_version_id", draft.id)).data).toEqual([]);
      expect((await owner.client.from("assessment_versions").select("id").eq("course_version_id", draft.id)).data).toEqual([]);

      const retryArgs = {
        ...args, p_request_key: randomUUID(), p_review_revision: 1, p_draft_revision: draft.draft_revision + 1,
      };
      const invalid = await owner.client.rpc("admit_course_generation", retryArgs);
      const invalidJob = generationReceipt.parse(invalid.data).job;
      const invalidClaim = await service.rpc("claim_course_generation");
      expect(invalidClaim.data).toMatchObject({ id: invalidJob.id });
      await runCourseGeneration(service, invalidClaim.data, new AbortController().signal, () => ({ lessons: [] }));
      expect(await owner.client.rpc("course_generation_status", { p_version_id: draft.id })).toMatchObject({
        error: null, data: { id: invalidJob.id, state: "failed", failure_code: "incomplete_response" },
      });
      expect((await owner.client.from("lessons").select("id").eq("course_version_id", draft.id)).data).toEqual([]);
      expect((await owner.client.from("assessment_versions").select("id").eq("course_version_id", draft.id)).data).toEqual([]);

      const atomic = await owner.client.rpc("admit_course_generation", { ...retryArgs, p_request_key: randomUUID() });
      const { job: atomicJob, review: atomicReview } = generationReceipt.parse(atomic.data);
      const atomicClaim = await service.rpc("claim_course_generation");
      const atomicToken = z.object({ id: z.literal(atomicJob.id), execution_token: z.uuid() }).parse(atomicClaim.data).execution_token;
      expect(await service.rpc("reserve_course_generation", {
        p_job_id: atomicJob.id, p_claim_token: atomicToken, p_digest: "a".repeat(64), p_input: 100, p_output: 100,
        p_pricing: { model: "gpt-6-luna", version: "fixture", inputUsdPerMillion: "0.01", outputUsdPerMillion: "0.01" },
        p_mode: "simulated",
      })).toMatchObject({ data: "granted", error: null });
      expect((await service.rpc("settle_ai_dispatch", { p_job_id: atomicJob.id, p_input: 100, p_output: 20 })).error).toBeNull();
      const answerFailure = await service.rpc("finish_course_generation", {
        p_job_id: atomicJob.id, p_token: atomicToken,
        p_changes: {
          course: { title: "Generated title", summary: "Generated summary", lessons: [{
            id: randomUUID(), position: 1, title: "Generated lesson", body_markdown: "Generated text",
            source_refs: [extraction.first], required_for_completion: null,
          }] },
          assessment: { title: "Generated assessment", questions: [{
            id: randomUUID(), position: 1, type: "multiple_choice", prompt: "Expected valid answer",
            options: [{ id: randomUUID(), position: 1, text: "An option" }],
            correct_option_id: randomUUID(), explanation: "The answer refers to an option that is absent.",
          }] },
        },
      });
      expect(answerFailure.error?.code).toBe("23503");
      const citationRequest = {
        source: confirmedSource({ draft_id: draft.id, draft_revision: retryArgs.p_draft_revision, review: atomicReview }),
        types: ["multiple_choice", "true_false"] as const,
        topics: [{ id: topicId, name: "Logic" }],
      };
      for (const citation of [[randomUUID()], []]) {
        const changes = validateGeneration(simulatedDraft(citationRequest), citationRequest);
        changes.assessment.questions[0].source_refs = citation;
        const result = await service.rpc("finish_course_generation", {
          p_job_id: atomicJob.id, p_token: atomicToken, p_changes: changes,
        });
        expect(result.error).toMatchObject({ code: "23514", message: "Generated content requires exact confirmed source citations" });
      }
      expect((await owner.client.from("lessons").select("id").eq("course_version_id", draft.id)).data).toEqual([]);
      expect((await owner.client.from("assessment_versions").select("id").eq("course_version_id", draft.id)).data).toEqual([]);
      expect((await owner.client.from("course_versions").select("draft_revision").eq("id", draft.id).single()).data)
        .toEqual({ draft_revision: draft.draft_revision + 1 });
      expect(await service.rpc("finish_course_generation", {
        p_job_id: atomicJob.id, p_token: atomicToken, p_failure: "temporary_failure", p_changes: null,
      })).toMatchObject({ data: true, error: null });

      const retry = await owner.client.rpc("admit_course_generation", { ...retryArgs, p_request_key: randomUUID() });
      expect(retry.error).toBeNull();
      const second = generationReceipt.parse(retry.data);
      const delivery = await service.rpc("claim_course_generation");
      expect(delivery.data).toMatchObject({ id: second.job.id });
      expect((await service.rpc("claim_course_generation")).data).toBeNull();
      await runCourseGeneration(service, delivery.data, new AbortController().signal, simulate);
      const token = z.object({ execution_token: z.uuid() }).parse(delivery.data).execution_token;
      expect(await service.rpc("finish_course_generation", {
        p_job_id: second.job.id, p_token: token, p_failure: "temporary_failure", p_changes: null,
      })).toMatchObject({ error: null, data: true });
      expect(await owner.client.rpc("course_generation_status", { p_version_id: draft.id })).toMatchObject({
        error: null, data: { id: second.job.id, state: "succeeded", failure_code: null },
      });
      await runHostedTestSql(`select pgmq.send('course_generation', jsonb_build_object('job_id', '${second.job.id}'::uuid))
        where exists (select 1 from public.processing_jobs where id = '${second.job.id}' and owner_id = '${owner.id}');`, "--yes");
      expect(await service.rpc("claim_course_generation")).toMatchObject({ data: null, error: null });
      expect(dispatches).toBe(1);
      expect((await owner.client.from("course_versions").select("title,summary,draft_revision,reviewed_revision").eq("id", draft.id).single()).data)
        .toMatchObject({ title: `${runId} saved title`, summary: "Keep this newer professor summary.",
          draft_revision: draft.draft_revision + 2, reviewed_revision: null });
      expect(await owner.client.rpc("owned_course_generation_citations", { p_version_id: draft.id })).toMatchObject({
        error: null, data: expect.arrayContaining([expect.objectContaining({
          entity_kind: "question", run_id: extraction.run, review_revision: 1, reference: `${extraction.figure}/${figureId}`,
        })]),
      });
      expect((await foreign.client.rpc("owned_course_generation_citations", { p_version_id: draft.id })).data).toEqual([]);
      const inspection = await runHostedTestSql(`
        select (select count(*)::int from private.ai_calls where job_id = '${first.job.id}') as skipped,
          (select count(*)::int from private.ai_calls where job_id = '${second.job.id}' and settled_at is not null) as dispatched,
          (select retry_of_job_id from public.processing_jobs where id = '${second.job.id}') as retry
      `, "--read-only");
      const rows = z.tuple([z.object({ skipped: z.literal(0), dispatched: z.literal(1), retry: z.literal(atomicJob.id) })]);
      z.union([rows, z.object({ rows })]).parse(JSON.parse(inspection));

      expect(await owner.client.rpc("admit_course_generation", args)).toMatchObject({
        error: null, data: { job: { id: first.job.id, state: "failed" } },
      });
      expect((await owner.client.rpc("admit_course_generation", {
        ...retryArgs, p_request_key: randomUUID(), p_draft_revision: draft.draft_revision + 2,
      })).error?.code).toBe("23514");
      const secondDraft = z.object({ id: z.uuid(), draft_revision: z.number() }).parse(
        (await owner.client.rpc("create_course_draft", { p_title: `${runId} second draft`, p_format: "text" })).data,
      );
      expect(await owner.client.rpc("course_generation_chat", { p_version_id: secondDraft.id })).toMatchObject({
        error: null, data: { revision: 0, types: [], turns: [] },
      });
      const oldImport = await seedGenerationExtraction(runId, owner.id, secondDraft.id);
      const newestImport = await seedGenerationExtraction(runId, owner.id, secondDraft.id);
      const turns = [
        { message: "Multiple choice and short-answer questions", types: [] },
        { message: "Multiple choice or true/false?", types: [] },
        { message: "Please use multiple-choice questions", types: ["multiple_choice"] },
        { message: "Also add true/false", types: ["multiple_choice", "true_false"] },
        { message: "Use true or false", types: ["true_false"] },
        { message: "Both, please", types: ["multiple_choice", "true_false"] },
      ];
      for (const [revision, { message, types }] of turns.entries()) {
        expect(await owner.client.rpc("course_generation_chat", {
          p_version_id: secondDraft.id, p_request_key: randomUUID(), p_revision: revision, p_message: message,
        })).toMatchObject({ error: null, data: { revision: revision + 1, types } });
      }
      expect((await owner.client.rpc("admit_course_generation", {
        ...args, p_version_id: secondDraft.id, p_draft_revision: secondDraft.draft_revision,
        p_run_id: oldImport.run, p_request_key: randomUUID(), p_preference_revision: turns.length, p_corrections: {}, p_additions: [],
      })).error?.code).toBe("PT409");

      const replacementArgs = {
        ...args, p_version_id: secondDraft.id, p_draft_revision: secondDraft.draft_revision,
        p_run_id: newestImport.run, p_request_key: randomUUID(), p_preference_revision: turns.length, p_corrections: {}, p_additions: [],
      };
      const waiting = generationReceipt.parse((await owner.client.rpc("admit_course_generation", replacementArgs)).data).job;
      await runHostedTestSql(`
        with timing as (select clock_timestamp() - interval '11 minutes' as accepted)
        update public.processing_jobs j set accepted_at = timing.accepted, deadline_at = timing.accepted + interval '10 minutes'
        from timing where j.id = '${waiting.id}' and j.owner_id = '${owner.id}';
      `, "--yes");
      expect(await owner.client.rpc("course_generation_status", { p_version_id: secondDraft.id })).toMatchObject({
        data: { id: waiting.id, state: "failed", failure_code: "timed_out" }, error: null,
      });
      expect(await service.rpc("claim_course_generation")).toMatchObject({ data: null, error: null });

      for (const [type, message] of [["multiple_choice", "Multiple choice"], ["true_false", "True/false"]] as const) {
        const single = z.object({ id: z.uuid(), draft_revision: z.int() }).parse(
          (await owner.client.rpc("create_course_draft", { p_title: `${runId} ${type}`, p_format: "text" })).data,
        );
        const source = await seedGenerationExtraction(runId, owner.id, single.id);
        expect(await owner.client.rpc("course_generation_chat", {
          p_version_id: single.id, p_request_key: randomUUID(), p_revision: 0, p_message: message,
        })).toMatchObject({ error: null, data: { types: [type] } });
        const singleArgs = {
          ...args, p_version_id: single.id, p_draft_revision: single.draft_revision,
          p_run_id: source.run, p_request_key: randomUUID(), p_corrections: {}, p_additions: [],
        };
        if (type === "true_false") {
          const late = generationReceipt.parse((await owner.client.rpc("admit_course_generation", singleArgs)).data);
          const lateClaim = await service.rpc("claim_course_generation");
          expect(lateClaim.data).toMatchObject({ id: late.job.id });
          await runCourseGeneration(service, lateClaim.data, new AbortController().signal, async (request) => {
            const generated = simulate(request);
            const newer = await owner.client.rpc("save_course_draft", {
              p_version_id: single.id, p_expected_revision: single.draft_revision,
              p_changes: { summary: "Preserve the professor's edit after dispatch." },
            });
            expect(newer.error).toBeNull();
            return generated;
          });
          expect(await owner.client.rpc("course_generation_status", { p_version_id: single.id }))
            .toMatchObject({ data: { id: late.job.id, state: "failed", failure_code: "stale_draft" } });
          expect((await owner.client.from("lessons").select("id").eq("course_version_id", single.id)).data).toEqual([]);
          singleArgs.p_draft_revision += 1;
        }
        const admitted = generationReceipt.parse((await owner.client.rpc("admit_course_generation", {
          ...singleArgs, p_request_key: randomUUID(),
        })).data);
        const claim = await service.rpc("claim_course_generation");
        expect(claim.data).toMatchObject({ id: admitted.job.id });
        await runCourseGeneration(service, claim.data, new AbortController().signal, simulate);
        expect(await owner.client.rpc("course_generation_status", { p_version_id: single.id }))
          .toMatchObject({ data: { id: admitted.job.id, state: "succeeded" } });
        const assessment = await owner.client.from("assessment_versions").select("id").eq("course_version_id", single.id).single();
        const stored = await owner.client.from("questions").select("type").eq("assessment_version_id", z.uuid().parse(assessment.data?.id));
        expect(new Set(stored.data?.map((question) => question.type))).toEqual(new Set([type]));
      }
      expect(dispatches).toBe(4);

      const revoked = generationReceipt.parse((await owner.client.rpc("admit_course_generation", {
        ...replacementArgs, p_request_key: randomUUID(),
      })).data).job;
      await runHostedTestSql(`update private.account_access set account_status = 'suspended'
        where profile_id = '${owner.id}' and exists (select 1 from auth.users
          where id = '${owner.id}' and split_part(email, '@', 1) = '${runId}-owner');`, "--yes");
      expect((await owner.client.rpc("course_generation_chat", { p_version_id: draft.id })).error?.code).toBe("42501");
      expect((await owner.client.rpc("course_generation_status", { p_version_id: draft.id })).error?.code).toBe("42501");
      const revokedClaim = await service.rpc("claim_course_generation");
      expect(revokedClaim.data).toMatchObject({ id: revoked.id });
      await runCourseGeneration(service, revokedClaim.data, new AbortController().signal);
      expect(await service.from("processing_jobs").select("state,failure_code").eq("id", revoked.id).single())
        .toMatchObject({ data: { state: "failed", failure_code: "access_lost" }, error: null });
      const revokedInspection = await runHostedTestSql(`
        select count(*)::int as count from private.ai_calls where job_id = '${revoked.id}'`, "--read-only");
      const noDispatch = z.tuple([z.object({ count: z.literal(0) })]);
      z.union([noDispatch, z.object({ rows: noDispatch })]).parse(JSON.parse(revokedInspection));
    } finally {
      await cleanGenerationFixtures(runId, owner.id);
    }
  });
}, 180_000);
