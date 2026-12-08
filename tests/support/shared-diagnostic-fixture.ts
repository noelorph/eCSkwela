import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/src/infrastructure/supabase/database.types";
import { runHostedTestSql } from "./hosted-test-sql";

async function writeFixtureSql(statement: string): Promise<void> {
  try {
    await runHostedTestSql(statement, "--yes");
  } catch {
    throw new Error("Guarded diagnostic fixture SQL failed or its outcome is uncertain.");
  }
}

const lockSlug = "ecskwela-test-shared-diagnostic-lock";
const snapshotSchema = z.object({
  id: z.uuid(),
  author: z.uuid(),
  enabled: z.boolean(),
  current_version: z.uuid().nullable(),
  versions: z.number().int(),
  drafts: z.number().int(),
  version_ids: z.array(z.uuid()),
  attempt_ids: z.array(z.uuid()),
  attempts: z.number().int(),
  answers: z.number().int(),
  topics: z.number().int(),
  digest: z.string().regex(/^[a-f0-9]{32}$/),
});

// Hash complete retained rows in SQL so the runner never receives learner answers.
const snapshotSql = `
  with diagnostic as (select * from public.assessments where purpose = 'diagnostic'),
  versions as (select v.* from public.assessment_versions v join diagnostic d on d.id = v.assessment_id),
  attempts as (select a.* from public.assessment_attempts a join versions v on v.id = a.assessment_version_id),
  answers as (select r.* from public.attempt_answers r join attempts a on a.id = r.attempt_id),
  topics as (select r.* from public.attempt_topic_results r join attempts a on a.id = r.attempt_id)
  select jsonb_build_object(
    'id', d.id, 'author', d.author_id, 'enabled', d.diagnostic_start_enabled,
    'current_version', private.current_diagnostic_version_id(),
    'versions', (select count(*) from versions),
    'drafts', (select count(*) from versions where published_at is null),
    'attempts', (select count(*) from attempts),
    'version_ids', array(select id from versions order by id),
    'attempt_ids', array(select id from attempts order by id),
    'answers', (select count(*) from answers),
    'topics', (select count(*) from topics),
    'digest', md5(jsonb_build_array(
      to_jsonb(d),
      (select jsonb_agg(to_jsonb(v) order by to_jsonb(v)) from versions v),
      (select jsonb_agg(to_jsonb(a) order by to_jsonb(a)) from attempts a),
      (select jsonb_agg(to_jsonb(r) order by to_jsonb(r)) from answers r),
      (select jsonb_agg(to_jsonb(r) order by to_jsonb(r)) from topics r)
    )::text)
  ) as snapshot from diagnostic d
`;

export async function readSharedDiagnosticSnapshot(): Promise<z.infer<typeof snapshotSchema> | null> {
  const rows = z.array(z.object({ snapshot: snapshotSchema })).max(1);
  const result = z.union([rows, z.object({ rows }).transform((value) => value.rows)]);
  return result.parse(JSON.parse(await runHostedTestSql(snapshotSql, "--read-only")))[0]?.snapshot ?? null;
}

const draftSchema = z.object({ id: z.uuid(), assessment_id: z.uuid(), draft_revision: z.number().int() });

export function sharedDiagnosticFixture(runId: string, ownerId: string, client: SupabaseClient<Database>) {
  const lockId = randomUUID();
  const lockOwner = `${runId}-diagnostic-lock`;
  const versions = new Set<string>();
  let id: string | undefined;
  let lockRequested = false;
  let original: Awaited<ReturnType<typeof readSharedDiagnosticSnapshot>> = null;
  const ownsLock = `select 1 from public.topics where id = '${lockId}' and slug = '${lockSlug}' and name = '${lockOwner}'`;
  const ownsAuthor = `select 1 from auth.users where id = '${ownerId}' and starts_with(email, '${runId}-')`;
  async function release(): Promise<void> {
    if (lockRequested) await writeFixtureSql(`delete from public.topics where exists (${ownsLock}) and id = '${lockId}';`);
  }
  const expectedSnapshot = () => original ? `'${JSON.stringify(original)}'::jsonb` : "null::jsonb";
  const snapshotMatches = () => `((${snapshotSql}) is not distinct from ${expectedSnapshot()})`;

  async function commission(): Promise<string> {
    if (lockRequested) throw new Error("Commission the diagnostic only once per fixture.");
    lockRequested = true;
    // The unique slug persists across the independent SQL, Auth and browser sessions.
    // A failed restoration keeps the lock for explicit operator recovery.
    await writeFixtureSql(`insert into public.topics (id, slug, name) values ('${lockId}', '${lockSlug}', '${lockOwner}');`);
    original = await readSharedDiagnosticSnapshot();
    if (original?.drafts) throw new Error("Cannot borrow a diagnostic with an unpublished draft.");
    id = original?.id ?? randomUUID();
    await writeFixtureSql(`
      do $fixture$
      begin
        perform 1 from public.topics where id = '${lockId}' and exists (${ownsLock}) for update;
        if not found or not exists (${ownsAuthor})
          then raise exception 'Missing diagnostic fixture ownership'; end if;
        perform 1 from public.assessments where purpose = 'diagnostic' for update;
        if not ${snapshotMatches()} then raise exception 'Diagnostic changed before fixture setup'; end if;
        ${original ? `update public.assessments set author_id = '${ownerId}', diagnostic_start_enabled = false
          where id = '${id}';` : `insert into public.assessments (id, purpose, author_id)
          values ('${id}', 'diagnostic', '${ownerId}');`}
      end $fixture$;
    `);
    return id;
  }

  function commissionedId(): string {
    if (!id) throw new Error("Commission a diagnostic for this fixture run first.");
    return id;
  }

  async function createDraft(): Promise<z.infer<typeof draftSchema>> {
    const assessmentId = commissionedId();
    const result = await client.rpc("create_diagnostic_draft");
    if (result.error) throw new Error("Could not create the fixture diagnostic draft.");
    const draft = draftSchema.parse(Array.isArray(result.data) ? result.data[0] : result.data);
    if (draft.assessment_id !== assessmentId || isRetainedVersion(draft.id)) {
      throw new Error("Unexpected diagnostic draft identity.");
    }
    versions.add(draft.id);
    return draft;
  }

  async function cleanup(studentIds: readonly string[]): Promise<void> {
    if (!id) return;
    const versionIds = [...versions].map((version) => `'${version}'`).join(", ");
    const students = studentIds.map((student) => `'${z.uuid().parse(student)}'`).join(", ");
    await writeFixtureSql(`
      do $fixture$
      declare owned_versions uuid[] := array[${versionIds}]::uuid[];
              owned_attempts uuid[];
      begin
        perform 1 from public.topics where id = '${lockId}' and exists (${ownsLock}) for update;
        if not found then raise exception 'Missing diagnostic fixture lock'; end if;
        perform 1 from public.assessments where purpose = 'diagnostic' for update;
        if ${snapshotMatches()} then return; end if;
        if not exists (${ownsAuthor}) or not exists (
          select 1 from public.assessments where id = '${id}' and author_id = '${ownerId}' and purpose = 'diagnostic'
        ) then raise exception 'Diagnostic fixture ownership changed'; end if;
        if exists (select 1 from public.assessment_versions where id = any(owned_versions)
          and (assessment_id <> '${id}' or (published_by is not null and published_by <> '${ownerId}')))
          then raise exception 'Diagnostic fixture version ownership changed'; end if;

        -- Browser starts can commit before a redirect reaches the test. Reconcile
        -- by exact student, diagnostic version and run-owned Auth identity.
        select array(select a.id from public.assessment_attempts a join auth.users u on u.id = a.student_id
          where a.assessment_version_id = any(owned_versions)
          and a.student_id = any(array[${students}]::uuid[]) and starts_with(u.email, '${runId}-')
        ) into owned_attempts;
        if exists (select 1 from public.assessment_attempts where assessment_version_id = any(owned_versions)
          and id <> all(owned_attempts)) then raise exception 'Fixture versions have foreign attempts'; end if;

        delete from public.attempt_answers where attempt_id = any(owned_attempts);
        delete from public.attempt_topic_results where attempt_id = any(owned_attempts);
        delete from public.assessment_attempts where id = any(owned_attempts);
        delete from public.assessment_versions where assessment_id = '${id}' and id = any(owned_versions);
        ${original ? `update public.assessments set author_id = '${original.author}',
            diagnostic_start_enabled = ${original.enabled} where id = '${id}';`
          : `delete from public.assessments where id = '${id}';`}
        if not ${snapshotMatches()} then raise exception 'Restored diagnostic differs from baseline'; end if;
      end $fixture$;
    `).catch(() => {
      throw new Error("Diagnostic cleanup could not verify restoration. The fixture lock is retained if cleanup did not commit.");
    });
  }

  function isRetainedVersion(versionId: string): boolean {
    return original?.version_ids.includes(versionId) ?? false;
  }

  return { commission, commissionedId, createDraft, cleanup, release, versions, isRetainedVersion };
}
