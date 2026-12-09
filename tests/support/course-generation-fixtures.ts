import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { assertHostedTestConfiguration, assertHostedTestReadiness, isRunOwnedFixture } from "./hosted-project";
import { runHostedTestSql } from "./hosted-test-sql";
import { removeFixtureCourses } from "./phase-02-course-cleanup";

export const FIGURE_EXPLANATION = "Either a partial or full scholarship satisfies the scholarship branch. The student must also make arrangements for higher learning and meet the other higher-learning requirements.";

function assertOwner(runId: string, owner: string): void {
  z.uuid().parse(owner);
  if (!isRunOwnedFixture(runId, `${runId}-owner`)) throw new Error("Expected a run-owned professor.");
}

export async function assertIdleGenerationQueues(): Promise<void> {
  await assertHostedTestReadiness();
  const count = z.object({ count: z.literal(0) });
  const rows = z.tuple([count]);
  const output = await runHostedTestSql(
    "select ((select count(*) from pgmq.q_authoring) + (select count(*) from pgmq.q_course_generation))::int as count",
    "--read-only",
  );
  z.union([rows, z.object({ rows })]).parse(JSON.parse(output));
}

export async function seedGenerationExtraction(runId: string, owner: string, version: string, original?: Buffer) {
  assertOwner(runId, owner);
  z.uuid().parse(version);
  const originalBucket = original && generationOriginalBucket();
  const source = randomUUID();
  const objectKey = `${owner}/${source}`;
  const job = randomUUID();
  const run = randomUUID();
  const first = randomUUID();
  const gap = randomUUID();
  const figure = randomUUID();
  // The synthetic AND/OR handout supplies controlled extraction text and page warnings.
  await runHostedTestSql(`
    do $generation_fixture$
    declare
      revision integer;
      accepted timestamptz := clock_timestamp();
      message bigint;
    begin
      if not exists (select 1 from auth.users where id = '${owner}' and
        split_part(email, '@', 1) = '${runId}-owner') then raise insufficient_privilege; end if;
      select v.draft_revision into strict revision from public.course_versions v join public.courses c on c.id = v.course_id
        where v.id = '${version}' and c.professor_id = '${owner}' and v.published_at is null;
      insert into public.source_files(id, owner_id, kind, object_key, original_filename, media_type, byte_size)
        values ('${source}', '${owner}', 'document', '${objectKey}', 'Synthetic AND-OR handout.pdf', 'application/pdf', ${original?.length ?? 100});
      select pgmq.send('authoring', jsonb_build_object('job_id', '${job}')) into strict message;
      insert into public.processing_jobs(id, owner_id, kind, request_key, source_file_id, target_version_id,
        live_target_version_id, input_draft_revision, accepted_at, deadline_at, queue_message_id, state, started_at, finished_at)
        values ('${job}', '${owner}', 'document_extraction', gen_random_uuid(), '${source}', '${version}',
        '${version}', revision, accepted, accepted + interval '10 minutes', message, 'succeeded', accepted, accepted);
      perform pgmq.delete('authoring', message);
      insert into public.extraction_runs(id, job_id, source_file_id, extractor_version, outcome, warnings, started_at, finished_at)
        values ('${run}', '${job}', '${source}', 'synthetic', 'succeeded', array['partial_text'], accepted, accepted);
      insert into public.source_segments(id, extraction_run_id, position, text, page_number, method, warnings) values
        ('${first}', '${run}', 1, 'Higher learning eligibility', 1, 'native', '{}'),
        ('${gap}', '${run}', 2, '', 2, 'unreadable', array['unreadable_page']),
        ('${figure}', '${run}', 3, '', 3, 'unreadable', array['unreadable_page']);
    end
    $generation_fixture$;
  `, "--yes");
  const removeOriginal = async (): Promise<void> => {
    if (!originalBucket) return;
    const { error } = await originalBucket.remove([objectKey]);
    if (error) throw new Error("Could not remove the generated course fixture's original file.");
  };
  if (original && originalBucket) {
    try {
      const { error } = await originalBucket.upload(objectKey, original, { contentType: "application/pdf" });
      if (error) throw new Error("Could not upload the generated course fixture's original file.");
    } catch (error) {
      await removeOriginal();
      throw error;
    }
  }
  return { run, source, first, figure, removeOriginal };
}

function generationOriginalBucket() {
  const { origin } = assertHostedTestConfiguration();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) throw new Error("The fixture original requires the isolated service-role key.");
  return createClient(origin, serviceKey, { auth: { persistSession: false } }).storage.from("private-course-files");
}

export async function cleanGenerationFixtures(runId: string, owner: string): Promise<void> {
  assertOwner(runId, owner);
  await removeFixtureCourses(runId, owner);
  await runHostedTestSql(`
    do $generation_cleanup$
    begin
      perform pg_advisory_xact_lock(5250301);
      if not exists (select 1 from auth.users where id = '${owner}' and
        split_part(email, '@', 1) = '${runId}-owner') then raise insufficient_privilege; end if;
      perform pgmq.delete('course_generation', r.message_id)
        from private.course_generation_requests r join public.processing_jobs j on j.id = r.job_id
        where j.owner_id = '${owner}';
      delete from private.course_generation_requests r using public.processing_jobs j
        where r.job_id = j.id and j.owner_id = '${owner}' and j.kind = 'course_draft';
      delete from private.ai_calls a using public.processing_jobs j
        where j.id = a.job_id and j.owner_id = '${owner}' and j.kind = 'course_draft';
      delete from public.processing_jobs where owner_id = '${owner}' and kind = 'course_draft';
      delete from public.source_segments s using public.extraction_runs r, public.processing_jobs j
        where s.extraction_run_id = r.id and r.job_id = j.id and j.owner_id = '${owner}';
      delete from public.extraction_runs r using public.processing_jobs j where r.job_id = j.id and j.owner_id = '${owner}';
      delete from public.processing_jobs where owner_id = '${owner}' and kind = 'document_extraction';
      delete from public.source_files where owner_id = '${owner}';
    end
    $generation_cleanup$;
  `, "--yes");
}
