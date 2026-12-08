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
} from "./hosted-project";
import { removeFixtureCourses } from "./phase-02-course-cleanup";

import { runHostedTestSql } from "./hosted-test-sql";
import { sharedDiagnosticFixture } from "./shared-diagnostic-fixture";

async function runFixtureSql(statement: string): Promise<void> {
  await assertHostedTestReadiness();
  await runHostedTestSql(statement, "--yes");
}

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
  createTopic: () => Promise<string>;
  createDiagnosticDraft: ReturnType<typeof sharedDiagnosticFixture>["createDraft"];
  commissionDiagnostic: () => Promise<string>;
  setDiagnosticAvailability: (versionId: string | null) => Promise<void>;
  publishIncompleteDiagnostic: () => Promise<void>;
  markPreviouslyReviewed: (kind: "course" | "assessment", versionId: string) => Promise<void>;
  setCourseAvailability: (courseId: string, availability: "archived" | "unpublished") => Promise<void>;
}

export async function withCourseAuthoringFixtures(
  runTest: (fixtures: AuthoringFixtures) => Promise<void>,
): Promise<void> {
  await assertHostedTestReadiness();
  const { origin, publishableKey } = assertHostedTestConfiguration();
  const runId = createFixtureRunId();
  const password = randomUUID();
  const ids: string[] = [];
  const topicId = randomUUID();
  const topicSlug = `${runId}-authoring-topic`;
  const failures: unknown[] = [];
  const professorIds: string[] = [];
  const studentIds: string[] = [];
  let diagnostic: ReturnType<typeof sharedDiagnosticFixture> | undefined;
  let topicRequested = false;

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
      else studentIds.push(applicant.id);
      return applicant;
    }

    const owner = await createAccount("owner", "professor");
    const shared = sharedDiagnosticFixture(runId, owner.id, owner.client);
    diagnostic = shared;
    await runTest({
      runId,
      password,
      owner,
      createAccount,
      async createTopic() {
        topicRequested = true;
        await runFixtureSql(`
          insert into public.topics (id, slug, name) values ('${topicId}', '${topicSlug}', '${topicSlug}');
        `);
        return topicId;
      },
      commissionDiagnostic: shared.commission,
      createDiagnosticDraft: shared.createDraft,
      async setDiagnosticAvailability(versionId) {
        const diagnosticId = shared.commissionedId();
        if (versionId !== null && shared.isRetainedVersion(z.uuid().parse(versionId))) {
          throw new Error("A retained diagnostic version cannot be enabled by a fixture.");
        }
        const expected = versionId === null ? "null" : `'${versionId}'`;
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
        const diagnosticId = shared.commissionedId();
        const versionId = randomUUID();
        shared.versions.add(versionId);
        // Simulate a legacy publication that omitted an individual question's topic mapping.
        await runFixtureSql(`
          do $fixture_incomplete_diagnostic$
          begin
            perform 1 from public.assessments a join auth.users u on u.id = a.author_id
            where a.id = '${diagnosticId}' and a.author_id = '${owner.id}' and a.purpose = 'diagnostic'
              and starts_with(u.email, '${runId}-') for update of a;
            if not found then raise exception 'Diagnostic is outside the active test run'; end if;
            insert into public.assessment_versions (id, assessment_id, purpose, version_number, title, policy,
              reviewed_revision, reviewed_by, reviewed_at, published_by, published_at)
            select '${versionId}', '${diagnosticId}', 'diagnostic', coalesce(max(version_number), 0) + 1, '${runId}-Legacy diagnostic fixture',
              '{"version":1,"feedback":"never"}', 1, '${owner.id}', now(), '${owner.id}', now()
            from public.assessment_versions where assessment_id = '${diagnosticId}';
            with mapped as (
              insert into public.questions (assessment_version_id, position, type, prompt)
              values ('${versionId}', 1, 'true_false', 'Mapped legacy fixture question') returning id
            )
            insert into public.question_topics (question_id, topic_id)
            select mapped.id, t.id from mapped join public.topics t on t.id = '${topicId}' and t.slug = '${topicSlug}';
            insert into public.questions (assessment_version_id, position, type, prompt)
            values ('${versionId}', 2, 'true_false', 'Unmapped legacy fixture question');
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
  } catch (error) {
    failures.push(error);
  } finally {
    let coursesRemoved = true;
    for (const professorId of professorIds) {
      try {
        await removeFixtureCourses(runId, professorId);
      } catch (error) {
        coursesRemoved = false;
        failures.push(error);
      }
    }
    let diagnosticRemoved = true;
    try {
      await diagnostic?.cleanup(studentIds);
    } catch (error) {
      diagnosticRemoved = false;
      failures.push(error);
    }
    if (coursesRemoved && diagnosticRemoved) {
      if (topicRequested) {
        try {
          await runFixtureSql(`delete from public.topics where id = '${topicId}' and slug = '${topicSlug}';`);
        } catch (error) {
          failures.push(error);
        }
      }
      const results = await Promise.allSettled(ids.map((id) => deleteFixtureUser(runId, id)));
      for (const result of results) if (result.status === "rejected") failures.push(result.reason);
    }
    if (diagnosticRemoved) {
      try {
        await diagnostic?.release();
      } catch (error) {
        failures.push(error);
      }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, `Course authoring or fixture cleanup failed for ${runId}.`);
}
