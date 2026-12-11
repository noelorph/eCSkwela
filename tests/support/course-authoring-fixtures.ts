import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/src/infrastructure/supabase/database.types";
import { authenticatorCode } from "./authenticator-code";
import {
  assertHostedTestConfiguration,
  assertHostedTestReadiness,
  assignFixtureAdministrator,
  createFixtureRunId,
  createFixtureUser,
  deleteFixtureUser,
  isRunOwnedFixture,
} from "./hosted-project";
import { runHostedTestSql } from "./hosted-test-sql";
import { removeFixtureCourses } from "./phase-02-course-cleanup";

const diagnosticSnapshot = z.object({
  id: z.uuid(),
  author_id: z.uuid(),
  start_enabled: z.boolean(),
  current_version_id: z.uuid().nullable(),
  versions: z.array(z.object({ id: z.uuid(), published: z.boolean() })),
  attempts: z.array(z.object({ id: z.uuid(), version_id: z.uuid() })),
});

const readDiagnosticSnapshotSql = `
  select jsonb_build_object(
    'id', a.id, 'author_id', a.author_id, 'start_enabled', a.diagnostic_start_enabled,
    'current_version_id', private.current_diagnostic_version_id(),
    'versions', coalesce((
      select jsonb_agg(jsonb_build_object('id', v.id, 'published', v.published_at is not null) order by v.id)
      from public.assessment_versions v where v.assessment_id = a.id
    ), '[]'::jsonb),
    'attempts', coalesce((
      select jsonb_agg(jsonb_build_object('id', t.id, 'version_id', t.assessment_version_id) order by t.id)
      from public.assessment_attempts t join public.assessment_versions v on v.id = t.assessment_version_id
      where v.assessment_id = a.id
    ), '[]'::jsonb)
  ) as snapshot
  from public.assessments a where a.purpose = 'diagnostic'
`;

interface AuthoringIdentity {
  id: string;
  email: string;
  client: SupabaseClient<Database>;
}

interface AuthoringFixtures {
  runId: string;
  password: string;
  owner: AuthoringIdentity;
  createAccount: (label: string, role: "professor" | "student") => Promise<AuthoringIdentity>;
  createTopic: (name?: string) => Promise<string>;
  commissionDiagnostic: () => Promise<string>;
  setDiagnosticAvailability: (versionId: string | null) => Promise<void>;
  publishIncompleteDiagnostic: () => Promise<void>;
  markPreviouslyReviewed: (kind: "course" | "assessment", versionId: string) => Promise<void>;
  setCourseAvailability: (courseId: string, availability: "archived" | "unpublished") => Promise<void>;
}

export async function withCourseAuthoringFixtures(
  runTest: (fixtures: AuthoringFixtures) => Promise<void>,
  options: { retainOnSuccess?: boolean } = {},
): Promise<void> {
  await assertHostedTestReadiness();
  const { origin, publishableKey } = assertHostedTestConfiguration();
  const runId = createFixtureRunId();
  const password = randomUUID();
  const ids: string[] = [];
  const topics = new Map<string, string>();
  const failures: unknown[] = [];
  const professorIds: string[] = [];
  let ownerId: string | undefined;
  let retain = false;
  let diagnosticId: string | undefined;
  let retainedDiagnostic: z.infer<typeof diagnosticSnapshot> | undefined;

  async function fixture(label: string, role?: "professor" | "student"): Promise<AuthoringIdentity> {
    const email = `${runId}-${label}@example.com`;
    const id = await createFixtureUser(runId, email, password, role ? {
      full_name: `Course authoring fixture ${label}`,
      requested_role: role,
    } : undefined);
    ids.push(id);
    const client = createClient<Database>(origin, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const signedIn = await client.auth.signInWithPassword({ email, password });
    if (signedIn.error || signedIn.data.user.id !== id) throw new Error("Could not sign in the authoring fixture.");
    return { id, email, client };
  }

  async function runFixtureSql(sql: string): Promise<string> {
    await assertHostedTestReadiness();
    // Callers interpolate validated fixture IDs or literal fixture values.
    return runHostedTestSql(sql, "--yes");
  }

  try {
    const reviewer = await fixture("reviewer");
    const factor = await reviewer.client.auth.mfa.enroll({ factorType: "totp" });
    if (factor.error) throw new Error("Could not enroll the authoring fixture authenticator.");
    const verified = await reviewer.client.auth.mfa.challengeAndVerify({
      factorId: factor.data.id,
      code: authenticatorCode(factor.data.totp.secret),
    });
    if (verified.error) throw new Error("Could not verify the authoring fixture authenticator.");
    await assignFixtureAdministrator(runId, reviewer.id, reviewer.client, factor.data.id);

    async function createAccount(label: string, role: "professor" | "student"): Promise<AuthoringIdentity> {
      const applicant = await fixture(label, role);
      const application = await applicant.client.from("account_applications").select("id").single();
      if (application.error) throw new Error("Could not read the authoring fixture application.");
      const decision = await reviewer.client.rpc("review_application_decision", {
        application_id: application.data.id,
        decision: "approved",
        decision_reason: runId,
      });
      const current = await applicant.client.rpc("current_access_role");
      if (decision.error || current.error || current.data !== role) {
        throw new Error("Could not approve the authoring fixture account.");
      }
      if (role === "professor") professorIds.push(applicant.id);
      return applicant;
    }

    const owner = await createAccount("owner", "professor");
    ownerId = owner.id;
    await runTest({
      runId,
      password,
      owner,
      createAccount,
      async createTopic(name) {
        const topicId = randomUUID();
        const topicSlug = `${runId}-authoring-topic${name ? `-${topics.size + 1}` : ""}`;
        const topicName = (name ?? topicSlug).replaceAll("'", "''");
        topics.set(topicId, topicSlug);
        await runFixtureSql(`
          insert into public.topics (id, slug, name) values ('${topicId}', '${topicSlug}', '${topicName}');
        `);
        return topicId;
      },
      async commissionDiagnostic() {
        if (diagnosticId || !isRunOwnedFixture(runId, owner.email.split("@")[0])) {
          throw new Error("Diagnostic setup requires a single assessment identity and a run-owned professor.");
        }
        const { rows } = z.object({
          rows: z.array(z.object({ snapshot: diagnosticSnapshot })).max(1),
        }).parse(JSON.parse(await runFixtureSql(readDiagnosticSnapshotSql)));
        const existing = rows[0]?.snapshot;
        if (existing && (options.retainOnSuccess || existing.versions.some((version) => !version.published))) {
          throw new Error("Cannot borrow a diagnostic with an existing draft or retain a borrowed diagnostic.");
        }
        diagnosticId = existing?.id ?? randomUUID();
        retainedDiagnostic = existing;
        await runFixtureSql(`
          do $fixture_diagnostic$
          begin
            if not exists (select 1 from auth.users where id = '${owner.id}' and starts_with(email, '${runId}-')) then
              raise exception 'Diagnostic author is outside the active test run';
            end if;
            ${existing ? `
              perform 1 from public.assessments where id = '${existing.id}' and purpose = 'diagnostic' for update;
              if not found or (${readDiagnosticSnapshotSql}) is distinct from '${JSON.stringify(existing)}'::jsonb
              then raise exception 'Diagnostic changed before fixture setup'; end if;
              update public.assessments set author_id = '${owner.id}', diagnostic_start_enabled = false
              where id = '${existing.id}';
            ` : `
              insert into public.assessments (id, purpose, author_id)
              values ('${diagnosticId}', 'diagnostic', '${owner.id}');
            `}
          end
          $fixture_diagnostic$;
        `);
        return diagnosticId;
      },
      async setDiagnosticAvailability(versionId) {
        if (!diagnosticId) throw new Error("Commission a diagnostic for this fixture run first.");
        const expected = versionId === null ? "null" : `'${z.uuid().parse(versionId)}'`;
        await runFixtureSql(`
          do $fixture_diagnostic_availability$
          begin
            if not exists (select 1 from public.assessments a join auth.users u on u.id = a.author_id
              where a.id = '${diagnosticId}' and a.author_id = '${owner.id}' and starts_with(u.email, '${runId}-'))
            then raise exception 'Diagnostic is outside the active test run'; end if;
            perform private.set_diagnostic_start_enabled('${diagnosticId}', ${versionId !== null}, ${expected});
          end
          $fixture_diagnostic_availability$;
        `);
      },
      async publishIncompleteDiagnostic() {
        if (!diagnosticId) throw new Error("Commission a diagnostic for this fixture run first.");
        const [topic] = topics;
        if (!topic) throw new Error("Create a topic before publishing the incomplete diagnostic fixture.");
        const [topicId, topicSlug] = topic;
        // Simulate a legacy publication that omitted an individual question's topic mapping.
        await runFixtureSql(`
          do $fixture_incomplete_diagnostic$
          declare version_id uuid;
          begin
            perform 1 from public.assessments a join auth.users u on u.id = a.author_id
            where a.id = '${diagnosticId}' and a.author_id = '${owner.id}' and a.purpose = 'diagnostic'
              and starts_with(u.email, '${runId}-') for update of a;
            if not found then raise exception 'Diagnostic is outside the active test run'; end if;
            insert into public.assessment_versions (assessment_id, purpose, version_number, title, policy,
              reviewed_revision, reviewed_by, reviewed_at, published_by, published_at)
            select '${diagnosticId}', 'diagnostic', max(version_number) + 1, '${runId}-Legacy diagnostic fixture',
              '{"version":1,"feedback":"never"}', 1, '${owner.id}', now(), '${owner.id}', now()
            from public.assessment_versions where assessment_id = '${diagnosticId}' returning id into version_id;
            with mapped as (
              insert into public.questions (assessment_version_id, position, type, prompt)
              values (version_id, 1, 'true_false', 'Mapped legacy fixture question') returning id
            )
            insert into public.question_topics (question_id, topic_id)
            select mapped.id, t.id from mapped join public.topics t on t.id = '${topicId}' and t.slug = '${topicSlug}';
            insert into public.questions (assessment_version_id, position, type, prompt)
            values (version_id, 2, 'true_false', 'Unmapped legacy fixture question');
          end
          $fixture_incomplete_diagnostic$;
        `);
      },
      async markPreviouslyReviewed(kind, versionId) {
        const id = z.uuid().parse(versionId);
        const ownedVersion = kind === "course"
          ? `public.course_versions v join public.courses c on c.id = v.course_id and c.professor_id = '${owner.id}'`
          : `public.assessment_versions v join public.assessments a on a.id = v.assessment_id and a.author_id = '${owner.id}'`;
        const versions = kind === "course" ? "public.course_versions" : "public.assessment_versions";
        await runFixtureSql(`
          do $fixture_legacy_review$
          begin
            update ${versions} target
            set reviewed_revision = draft_revision, reviewed_by = '${owner.id}', reviewed_at = now()
            where target.id = '${id}' and target.published_at is null and exists (
              select 1 from ${ownedVersion} where v.id = target.id
            ) and exists (
              select 1 from auth.users where id = '${owner.id}' and starts_with(email, '${runId}-')
            );
            if not found then raise exception 'Legacy review requires an unpublished draft in this fixture run'; end if;
          end
          $fixture_legacy_review$;
        `);
      },
      async setCourseAvailability(courseId, availability) {
        const id = z.uuid().parse(courseId);
        const state = z.enum(["archived", "unpublished"]).parse(availability);
        await runFixtureSql(`
          do $fixture_availability$
          begin
            update public.courses
            set availability = '${state}', moderated_by = '${reviewer.id}',
                moderated_at = now(), moderation_reason = '${runId}', updated_at = now()
            where id = '${id}' and professor_id = '${owner.id}' and current_published_version_id is not null
              and exists (select 1 from auth.users
                where id = '${owner.id}' and starts_with(email, '${runId}-'));
            if not found then raise exception 'Only a published course in this fixture run may be changed'; end if;
          end
          $fixture_availability$;
        `);
      },
    });
    retain = options.retainOnSuccess === true;
  } catch (error) {
    failures.push(error);
  }
  if (!retain) {
    let coursesRemoved = true;
    for (const professorId of professorIds) {
      try {
        await removeFixtureCourses(runId, professorId);
      } catch (error) {
        coursesRemoved = false;
        failures.push(error);
      }
    }
    let diagnosticRemoved = !diagnosticId;
    if (diagnosticId && ownerId) {
      try {
        const retained = retainedDiagnostic;
        const retainedVersions = retained?.versions.map(({ id }) => `'${id}'::uuid`).join(", ") ?? "";
        await runFixtureSql(`
          do $fixture_diagnostic_cleanup$
          declare
            run_versions uuid[];
            run_attempts uuid[];
          begin
            perform 1 from public.assessments
            where id = '${diagnosticId}' and author_id = '${ownerId}' and purpose = 'diagnostic'
              and exists (select 1 from auth.users where id = '${ownerId}' and starts_with(email, '${runId}-'))
            for update;
            if not found then
              ${retained ? `
                if (${readDiagnosticSnapshotSql}) is distinct from '${JSON.stringify(retained)}'::jsonb
                then raise exception 'Retained diagnostic does not match its original state'; end if;
              ` : ""}
              return;
            end if;

            select array(select id from public.assessment_versions
              where assessment_id = '${diagnosticId}' and id <> all(array[${retainedVersions}]::uuid[]))
              into run_versions;
            select array(select t.id from public.assessment_attempts t
              join public.assessment_versions v on v.id = t.assessment_version_id
              join auth.users u on u.id = t.student_id
              where v.assessment_id = '${diagnosticId}' and starts_with(u.email, '${runId}-'))
              into run_attempts;

            if exists (
              select 1 from public.assessment_attempts
              where assessment_version_id = any(run_versions) and id <> all(run_attempts)
            ) then raise exception 'Diagnostic fixture versions have attempts outside the active test run'; end if;

            delete from public.attempt_answers where attempt_id = any(run_attempts);
            delete from public.attempt_topic_results where attempt_id = any(run_attempts);
            delete from public.assessment_attempts where id = any(run_attempts);
            delete from public.assessment_versions where id = any(run_versions);
            ${retained ? `
              update public.assessments set author_id = '${retained.author_id}',
                diagnostic_start_enabled = ${retained.start_enabled}
              where id = '${diagnosticId}';
              if (${readDiagnosticSnapshotSql}) is distinct from '${JSON.stringify(retained)}'::jsonb
              then raise exception 'Retained diagnostic does not match its original state'; end if;
            ` : `
              delete from public.assessments where id = '${diagnosticId}';
            `}
          end
          $fixture_diagnostic_cleanup$;
        `);
        diagnosticRemoved = true;
      } catch (error) {
        failures.push(error);
      }
    }
    if (coursesRemoved && diagnosticRemoved) {
      for (const [topicId, topicSlug] of topics) {
        try {
          await runFixtureSql(`delete from public.topics where id = '${topicId}' and slug = '${topicSlug}';`);
        } catch (error) {
          failures.push(error);
        }
      }
      const results = await Promise.allSettled(ids.map((id) => deleteFixtureUser(runId, id)));
      for (const result of results) if (result.status === "rejected") failures.push(result.reason);
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, `Course authoring or fixture cleanup failed for ${runId}.`);
}
